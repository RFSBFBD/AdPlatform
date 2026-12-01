<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** One agency customer. Connected ad accounts belong to a client so every report can be scoped to it. */
class Client extends Model
{
    protected $fillable = ['user_id', 'name', 'currency', 'brand_color', 'logo_url', 'notes'];

    public function accounts()
    {
        return $this->hasMany(ConnectedAdAccount::class)->withoutGlobalScope(\App\Models\Scopes\ClientWorkspaceScope::class);
    }
}
