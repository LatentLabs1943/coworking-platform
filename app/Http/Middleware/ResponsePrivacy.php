<?php
namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class ResponsePrivacy
{
    public function handle(Request $request,Closure $next)
    {
        $response=$next($request);
        // Sanctum needs Origin or Referer to recognize first-party sessions.
        // Browser GETs omit Origin; retain only the site origin, never a reset
        // token, path or query string, and never send it on HTTPS downgrades.
        $response->headers->set('Referrer-Policy','strict-origin');
        $response->headers->set('X-Content-Type-Options','nosniff');
        $response->headers->set('X-Frame-Options','DENY');
        $response->headers->set('Permissions-Policy','camera=(), microphone=(), geolocation=()');
        if ($request->is('api/*')) $response->headers->set('Cache-Control','no-store, private');
        return $response;
    }
}
