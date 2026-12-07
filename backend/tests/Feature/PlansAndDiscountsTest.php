<?php

namespace Tests\Feature;

use App\Models\AgencySubscription;
use App\Models\DiscountCode;
use App\Models\VerificationCode;
use App\Models\Plan;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\TestCase;

/** Plans are editable rows and discount codes are the owner's, so both are exercised through the admin API. */
class PlansAndDiscountsTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleAndPermissionSeeder::class);
        Plan::flush();
    }

    private function admin(): User
    {
        return User::where('email', env('ADMIN_BOOTSTRAP_EMAIL', 'admin@adplatform.local'))->firstOrFail();
    }

    private function phoneToken(string $phone = '+201055370118'): string
    {
        $token = Str::random(48);
        VerificationCode::create([
            'channel' => 'whatsapp',
            'destination' => $phone,
            'purpose' => 'signup',
            'code_hash' => bcrypt('123456'),
            'expires_at' => now()->addMinutes(10),
            'verified_at' => now(),
            'token_hash' => hash('sha256', $token),
            'token_expires_at' => now()->addMinutes(30),
            'delivery_status' => 'test',
        ]);

        return $token;
    }

    public function test_catalogue_lists_active_plans_with_their_features(): void
    {
        $res = $this->getJson('/api/v1/plans/catalog');

        $res->assertOk();
        $keys = collect($res->json('data.plans'))->pluck('key')->all();
        $this->assertContains('starter', $keys);
        $this->assertContains('agency', $keys);
        // The free plan lives in the same catalogue now, so the pricing page and the
        // API read one source.
        $this->assertContains('trial', $keys);

        $agency = collect($res->json('data.plans'))->firstWhere('key', 'agency');
        $this->assertTrue($agency['is_featured']);
        $this->assertSame(2500, (int) $agency['price_egp']);
        $this->assertNotEmpty($agency['features_ar']);
        $this->assertSame((int) round(2500 * (int) config('platform.annual_months')), (int) $agency['yearly_price_egp']);
    }

    public function test_the_owner_can_add_a_plan_and_it_becomes_choosable_at_signup(): void
    {
        $create = $this->actingAs($this->admin(), 'sanctum')->postJson('/api/v1/platform/plans', [
            'key' => 'scale',
            'label_ar' => 'سكيل',
            'label_en' => 'Scale',
            'price_egp' => 9000,
            'workspaces' => 50,
            'seats' => 20,
            'platforms' => 5,
            'ai_credits' => 3000,
            'max_ad_accounts' => 100,
            'features_ar' => ['مساحات عملاء: 50', 'دعم أولوية'],
            'features_en' => ['Client workspaces: 50', 'Priority support'],
            'is_featured' => true,
            'is_active' => true,
            'sort_order' => 60,
        ]);

        $create->assertCreated()->assertJsonPath('data.key', 'scale');

        $catalog = $this->getJson('/api/v1/plans/catalog');
        $scale = collect($catalog->json('data.plans'))->firstWhere('key', 'scale');
        $this->assertNotNull($scale);
        $this->assertTrue($scale['is_featured']);
        $this->assertSame(['مساحات عملاء: 50', 'دعم أولوية'], $scale['features_ar']);

        $payload = [
            'name' => 'Scale Agency',
            'email' => 'scale_' . uniqid() . '@example.com',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
            'whatsapp' => '+201055370118',
            'plan' => 'scale',
        ];
        $this->postJson('/api/v1/auth/register', $payload)->assertCreated();
        $this->assertSame('scale', User::where('email', $payload['email'])->firstOrFail()->subscription->plan);
    }

    public function test_a_plan_that_agencies_use_cannot_be_deleted(): void
    {
        $admin = $this->admin();
        $plan = Plan::where('key', 'agency')->firstOrFail();

        $user = User::create([
            'name' => 'Using Agency',
            'email' => 'using_' . uniqid() . '@example.com',
            'password' => bcrypt('Password123!'),
            'status' => 'pending',
        ]);
        $user->assignRole('Agency');
        AgencySubscription::create(['user_id' => $user->id, 'plan' => 'agency', 'status' => 'pending']);

        $this->actingAs($admin, 'sanctum')->deleteJson("/api/v1/platform/plans/{$plan->id}")
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'PLAN_IN_USE');

        // Retiring it instead is allowed, and it disappears from the public catalogue.
        $this->actingAs($admin, 'sanctum')->putJson("/api/v1/platform/plans/{$plan->id}", [
            'key' => 'agency',
            'label_ar' => 'وكالة',
            'label_en' => 'Agency',
            'is_active' => false,
        ])->assertOk();

        $keys = collect($this->getJson('/api/v1/plans/catalog')->json('data.plans'))->pluck('key')->all();
        $this->assertNotContains('agency', $keys);
    }

    public function test_only_the_owner_edits_plans(): void
    {
        $agency = User::create([
            'name' => 'Plain Agency',
            'email' => 'plain_' . uniqid() . '@example.com',
            'password' => bcrypt('Password123!'),
            'status' => 'active',
        ]);
        $agency->assignRole('Agency');

        $this->actingAs($agency, 'sanctum')->getJson('/api/v1/platform/plans')->assertNotFound();
        $this->actingAs($agency, 'sanctum')->postJson('/api/v1/platform/plans', [
            'key' => 'free', 'label_ar' => 'مجاني', 'label_en' => 'Free',
        ])->assertNotFound();
    }

    public function test_a_discount_code_is_checked_and_applied_at_signup(): void
    {
        $admin = $this->admin();

        $this->actingAs($admin, 'sanctum')->postJson('/api/v1/platform/discount-codes', [
            'code' => 'launch25',
            'percent' => 25,
            'is_active' => true,
            'max_uses' => 2,
        ])->assertCreated()->assertJsonPath('data.code', 'LAUNCH25');

        $check = $this->getJson('/api/v1/plans/discount/launch25?plan=agency');
        $check->assertOk()
            ->assertJsonPath('data.valid', true)
            ->assertJsonPath('data.percent', 25)
            ->assertJsonPath('data.final_price_egp', 1875);

        $payload = [
            'name' => 'Discounted Agency',
            'email' => 'disc_' . uniqid() . '@example.com',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
            'whatsapp' => '+201055370118',
            'plan' => 'agency',
            'discount_code' => 'LAUNCH25',
        ];
        $this->postJson('/api/v1/auth/register', $payload)->assertCreated();

        $sub = User::where('email', $payload['email'])->firstOrFail()->subscription;
        $this->assertSame('LAUNCH25', $sub->discount_code);
        $this->assertSame(25, $sub->discount_percent);
        // A use is counted when the subscription is activated, not when the form is
        // submitted, so an abandoned sign-up cannot exhaust a code.
        $this->assertSame(0, DiscountCode::where('code', 'LAUNCH25')->firstOrFail()->uses);
    }

    public function test_a_wrong_or_exhausted_discount_code_does_not_block_the_signup_silently(): void
    {
        $email = 'bad_' . uniqid() . '@example.com';

        // A code we cannot honour never blocks the account; it is simply not applied.
        $this->postJson('/api/v1/auth/register', [
            'name' => 'Agency',
            'email' => $email,
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
            'whatsapp' => '+201055370118',
            'plan' => 'starter',
            'discount_code' => 'NOPE',
        ])->assertCreated();

        $this->assertNull(User::where('email', $email)->firstOrFail()->subscription->discount_code);

        $expired = DiscountCode::create([
            'code' => 'OLD', 'percent' => 10, 'is_active' => true, 'expires_at' => now()->subDay(),
        ]);
        $this->assertFalse($expired->isUsable());

        $this->getJson('/api/v1/plans/discount/OLD?plan=starter')
            ->assertOk()
            ->assertJsonPath('data.valid', false);
    }
}
