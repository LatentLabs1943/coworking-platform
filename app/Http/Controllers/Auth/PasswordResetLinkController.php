<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\ValidationException;

class PasswordResetLinkController extends Controller
{
    /**
     * Handle an incoming password reset link request.
     *
     * @throws \Illuminate\Validation\ValidationException
     */
    public function store(Request $request): JsonResponse
    {
        abort_if(app()->environment('production') && !\App\Services\BookingMailDelivery::enabled(), 503, 'Email recovery has not been configured. Contact the studio administrator.');
        $request->validate([
            'email' => ['required', 'email'],
        ]);

        // We will send the password reset link to this user. Once we have attempted
        // to send the link, we will examine the response then see the message we
        // need to show to the user. Finally, we'll send out a proper response.
        try {
            Password::sendResetLink($request->only('email'));
        } catch (\Throwable $error) {
            \Illuminate\Support\Facades\Log::warning('Password recovery email delivery failed.', ['exception_type' => get_class($error)]);
            abort(503, 'Email delivery is temporarily unavailable. Please try again later.');
        }
        // The response must not disclose whether an address has an account.
        return response()->json(['status' => 'If an account exists, a reset link will be sent.']);
    }
}
