<?php

namespace Tests\Feature;

use App\Services\Ops\GithubOidcVerifier;
use App\Services\Ops\ScheduledJobRunner;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * The external scheduler is the only thing that runs the scheduled work on the
 * deployed host. Its route has to be unopenable by anyone else (a forged or
 * borrowed token must not execute commands), and the runner must not leak what
 * those commands print into a public workflow log.
 */
class ScheduledJobsTest extends TestCase
{
    use DatabaseTransactions;

    private const KID = 'test-key-1';

    /** @var resource|\OpenSSLAsymmetricKey */
    private $privateKey;

    private string $modulus = '';

    private string $exponent = '';

    protected function setUp(): void
    {
        parent::setUp();

        $resource = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
        $this->assertNotFalse($resource, 'openssl could not create a test key');
        $details = openssl_pkey_get_details($resource);
        $this->privateKey = $resource;
        $this->modulus = $this->base64Url($details['rsa']['n']);
        $this->exponent = $this->base64Url($details['rsa']['e']);
    }

    private function base64Url(string $raw): string
    {
        return rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');
    }

    private function fakeJwks(string $kid = self::KID): void
    {
        Http::fake([
            'token.actions.githubusercontent.com/*' => Http::response([
                'keys' => [[
                    'kty' => 'RSA',
                    'use' => 'sig',
                    'alg' => 'RS256',
                    'kid' => $kid,
                    'n' => $this->modulus,
                    'e' => $this->exponent,
                ]],
            ]),
        ]);
    }

    /** @param array<string, mixed> $overrides */
    private function token(array $overrides = [], ?string $kid = null, bool $sign = true): string
    {
        $header = ['alg' => 'RS256', 'typ' => 'JWT', 'kid' => $kid ?? self::KID];
        $claims = array_merge([
            'iss' => GithubOidcVerifier::ISSUER,
            'aud' => GithubOidcVerifier::AUDIENCE,
            'repository' => GithubOidcVerifier::REPOSITORY,
            'ref' => GithubOidcVerifier::REF,
            'iat' => time() - 5,
            'nbf' => time() - 5,
            'exp' => time() + 300,
        ], $overrides);

        $signing = $this->base64Url(json_encode($header)).'.'.$this->base64Url(json_encode($claims));
        $signature = '';
        if ($sign) {
            openssl_sign($signing, $signature, $this->privateKey, OPENSSL_ALGO_SHA256);
        }

        return $signing.'.'.$this->base64Url((string) $signature);
    }

    private function markEveryJobAsRun(): void
    {
        foreach (array_keys(ScheduledJobRunner::JOBS) as $command) {
            Cache::put('scheduled-job:'.$command, 'prefilled', now()->addMinutes(10));
        }
    }

    public function test_a_call_without_a_token_is_refused(): void
    {
        $this->postJson('/api/v1/internal/cron/run')
            ->assertStatus(401)
            ->assertJsonPath('error.reason', 'missing');
    }

    public function test_a_forged_or_foreign_token_is_refused_and_never_echoed(): void
    {
        $this->fakeJwks();

        // Signed by a key GitHub never published: the shape is right, the signature is not.
        $foreign = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
        $signing = $this->base64Url(json_encode(['alg' => 'RS256', 'typ' => 'JWT', 'kid' => self::KID]))
            .'.'.$this->base64Url(json_encode([
                'iss' => GithubOidcVerifier::ISSUER,
                'aud' => GithubOidcVerifier::AUDIENCE,
                'repository' => GithubOidcVerifier::REPOSITORY,
                'ref' => GithubOidcVerifier::REF,
                'exp' => time() + 300,
            ]));
        openssl_sign($signing, $foreignSig, $foreign, OPENSSL_ALGO_SHA256);
        $foreignToken = $signing.'.'.$this->base64Url((string) $foreignSig);

        $cases = [
            'signature' => [$foreignToken, null],
            'malformed' => [$this->token([], null, false), null],
            'audience' => [$this->token(['aud' => 'someone-else']), null],
            'repository' => [$this->token(['repository' => 'attacker/Other']), null],
            'ref' => [$this->token(['ref' => 'refs/heads/feature']), null],
            'expired' => [$this->token(['exp' => time() - 600]), null],
            'unknown_key' => [$this->token([], 'rotated-key'), null],
        ];

        foreach ($cases as $reason => [$token, $_]) {
            $response = $this->postJson('/api/v1/internal/cron/run', [], ['Authorization' => 'Bearer '.$token]);

            $response->assertStatus(401)->assertJsonPath('error.reason', $reason);
            // The refusal says why in a fixed code, and repeats nothing it was given.
            $this->assertStringNotContainsString($token, $response->getContent());
        }
    }

    public function test_an_unsigned_token_is_refused(): void
    {
        $header = ['alg' => 'none', 'typ' => 'JWT'];
        $claims = [
            'iss' => GithubOidcVerifier::ISSUER,
            'aud' => GithubOidcVerifier::AUDIENCE,
            'repository' => GithubOidcVerifier::REPOSITORY,
            'ref' => GithubOidcVerifier::REF,
            'exp' => time() + 300,
        ];
        $token = $this->base64Url(json_encode($header)).'.'.$this->base64Url(json_encode($claims)).'.';

        $this->postJson('/api/v1/internal/cron/run', [], ['Authorization' => 'Bearer '.$token])
            ->assertStatus(401)
            ->assertJsonPath('error.reason', 'algorithm');
    }

    public function test_a_token_for_this_repository_runs_the_due_jobs_once(): void
    {
        $this->fakeJwks();
        $this->markEveryJobAsRun();

        $this->postJson('/api/v1/internal/cron/run', [], ['Authorization' => 'Bearer '.$this->token()])
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('ran', [])
            ->assertJsonCount(count(ScheduledJobRunner::JOBS), 'skipped');
    }

    public function test_the_runner_reports_no_command_output_and_only_safe_summaries(): void
    {
        // `inspire` prints a quotation: nothing about it may reach the caller.
        $runner = new ScheduledJobRunner(['inspire' => 55]);

        $result = $runner->runDue();

        $this->assertTrue($result['ok']);
        $this->assertSame('inspire', $result['ran'][0]['command']);
        $this->assertSame(0, $result['ran'][0]['exit']);
        $this->assertArrayNotHasKey('output', $result['ran'][0]);
        $this->assertSame([], $result['ran'][0]['summary']);
    }

    public function test_a_real_command_reports_a_counting_summary_and_then_waits(): void
    {
        $runner = new ScheduledJobRunner(['trials:expire' => 55]);

        $first = $runner->runDue();
        $this->assertTrue($first['ok']);
        $this->assertArrayHasKey('expired', $first['ran'][0]['summary']);
        $this->assertIsInt($first['ran'][0]['summary']['expired']);

        $second = $runner->runDue();
        $this->assertSame([], $second['ran']);
        $this->assertSame(['trials:expire'], $second['skipped']);
    }

    public function test_a_failing_job_is_retried_on_the_next_call(): void
    {
        $runner = new ScheduledJobRunner(['no-such-command' => 55]);

        $first = $runner->runDue();
        $this->assertFalse($first['ok']);
        $this->assertNotSame(0, $first['ran'][0]['exit']);

        // Its slot is released, so the next tick tries again instead of waiting an hour.
        $second = $runner->runDue();
        $this->assertCount(1, $second['ran']);
        $this->assertSame([], $second['skipped']);
    }
}
