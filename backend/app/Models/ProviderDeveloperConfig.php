<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ProviderDeveloperConfig extends Model
{
    protected $fillable = [
        'provider',
        'app_id',
        'app_secret',
        'developer_token',
        'redirect_uri',
        'api_version',
        'is_enabled',
        'extra_settings',
        'last_tested_at',
        'test_status',
        'test_error',
    ];

    protected $casts = [
        'app_secret' => 'encrypted',
        'developer_token' => 'encrypted',
        'extra_settings' => 'array',
        'is_enabled' => 'boolean',
        'last_tested_at' => 'datetime',
    ];

    /**
     * Return safe, masked representation for frontend exposure.
     */
    public function toSafeArray(): array
    {
        return [
            'id' => $this->id,
            'provider' => $this->provider,
            'app_id' => $this->app_id,
            'has_secret' => !empty($this->app_secret),
            'masked_secret' => $this->maskSecret($this->app_secret),
            'has_developer_token' => !empty($this->developer_token),
            'masked_developer_token' => $this->maskSecret($this->developer_token),
            // Google moved API access to the Cloud project on 10 Sep 2026, so the project and its access
            // level are what identify the app now. The developer token is kept only for older setups.
            'project_id' => $this->extra_settings['project_id'] ?? null,
            'access_level' => $this->extra_settings['access_level'] ?? null,
            // The exact address to register with the provider. It is built here, on the server, so the app
            // never has to guess its own API origin.
            'oauth_callback_url' => url('/api/v1/integrations/oauth/'.$this->provider.'/callback'),
            'redirect_uri' => $this->redirect_uri,
            'api_version' => $this->api_version,
            'region' => $this->provider==='amazon'?($this->extra_settings['region']??null):null,
            'is_enabled' => $this->is_enabled,
            'last_tested_at' => $this->last_tested_at?->toIso8601String(),
            'test_status' => $this->test_status,
            'test_error' => $this->test_error,
            'updated_at' => $this->updated_at->toIso8601String(),
        ];
    }

    private function maskSecret(?string $value): ?string
    {
        if (empty($value)) {
            return null;
        }

        $length = strlen($value);
        if ($length <= 4) {
            return '••••••••';
        }

        $last4 = substr($value, -4);
        return '••••••••' . $last4;
    }
}
