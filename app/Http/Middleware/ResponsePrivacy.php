<?php
namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class ResponsePrivacy
{
    public function handle(Request $request,Closure $next)
    {
        $response=$next($request);
        $response->headers->set('Referrer-Policy','no-referrer');
        $response->headers->set('X-Content-Type-Options','nosniff');
        $response->headers->set('X-Frame-Options','DENY');
        $response->headers->set('Permissions-Policy','camera=(), microphone=(), geolocation=()');
        if ($request->is('api/*')) $response->headers->set('Cache-Control','no-store, private');
        return $response;
    }
}
