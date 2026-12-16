<?php

namespace App\Providers;

use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        \Illuminate\Support\Facades\RateLimiter::for('payment-orders', fn ($request) =>
            \Illuminate\Cache\RateLimiting\Limit::perMinute(10)->by('payment-orders:'.$request->user()?->id));
        \Illuminate\Support\Facades\RateLimiter::for('receipt-verification', fn ($request) =>
            \Illuminate\Cache\RateLimiting\Limit::perMinute(6)->by('receipt-verification:'.$request->user()?->id));
        \Illuminate\Support\Facades\RateLimiter::for('billing-webhooks', fn ($request) =>
            \Illuminate\Cache\RateLimiting\Limit::perMinute(90)->by('billing-webhooks:'.$request->ip()));
        require base_path('routes/channels.php');
        \Illuminate\Support\Facades\Mail::extend('brevo', fn () => new \App\Mail\BrevoTransport());
        ResetPassword::createUrlUsing(function (object $notifiable, string $token) {
            return config('app.frontend_url')."/password-reset/$token?".http_build_query(['email' => $notifiable->getEmailForPasswordReset()]);
        });
    }
}
