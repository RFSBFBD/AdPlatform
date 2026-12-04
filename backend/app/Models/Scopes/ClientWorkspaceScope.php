<?php

namespace App\Models\Scopes;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Scope;

/**
 * When a client workspace is selected for the current request, every ConnectedAdAccount query is limited to
 * that client's accounts. Because dashboards, campaigns, coverage, OR and sync all start from the account
 * list, one scope carries the client choice through all of them. With no workspace selected nothing changes.
 */
final class ClientWorkspaceScope implements Scope
{
    private static ?int $clientId = null;
    /** @var int[]|null a restricted team member only ever sees these clients' accounts */
    private static ?array $allowed = null;

    public static function restrictTo(?array $ids): void
    {
        self::$allowed = $ids;
    }

    public static function set(?int $clientId): void
    {
        self::$clientId = $clientId;
    }

    public static function current(): ?int
    {
        return self::$clientId;
    }

    public function apply(Builder $builder, Model $model): void
    {
        if (self::$clientId !== null) {
            $builder->where($model->getTable().'.client_id', self::$clientId);
        } elseif (self::$allowed !== null) {
            $builder->whereIn($model->getTable().'.client_id', self::$allowed);
        }
    }
}
