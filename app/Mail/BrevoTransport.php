<?php

namespace App\Mail;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mailer\SentMessage;
use Symfony\Component\Mailer\Transport\AbstractTransport;
use Symfony\Component\Mime\MessageConverter;

class BrevoTransport extends AbstractTransport
{
    public function __toString(): string { return 'brevo+https'; }
    protected function doSend(SentMessage $message): void
    {
        $email = MessageConverter::toEmail($message->getOriginalMessage());
        $key = config('services.brevo.key');
        if (!$key) throw new TransportException('The email API is not configured.');
        $sender = $email->getFrom()[0];
        // Brevo accepts an omitted display name but rejects an empty one.
        $addressPayload = fn ($address) => array_filter(
            ['email' => $address->getAddress(), 'name' => $address->getName()],
            fn ($value) => $value !== ''
        );
        $payload = ['sender' => $addressPayload($sender),
            'to' => array_values(array_map($addressPayload, $email->getTo())),
            'subject' => $email->getSubject()];
        if ($email->getHtmlBody()) $payload['htmlContent'] = $email->getHtmlBody();
        if ($email->getTextBody()) $payload['textContent'] = $email->getTextBody();
        if ($header = $email->getHeaders()->get('X-Coworking-Event')) $payload['headers'] = ['IdempotencyKey' => $header->getBodyAsString()];
        try {
            $response = Http::connectTimeout(3)->timeout(10)->withHeaders(['api-key' => $key])->acceptJson()->post('https://api.brevo.com/v3/smtp/email', $payload);
        } catch (\Throwable $error) {
            $previous = $error->getPrevious();
            $context = $previous && method_exists($previous, 'getHandlerContext') ? $previous->getHandlerContext() : [];
            Log::warning('Transactional email connection failed.', ['provider' => 'brevo', 'exception_type' => get_class($error), 'curl_errno' => $context['errno'] ?? null]);
            // Provider responses and request objects may contain personal data or credentials.
            throw new TransportException('The email provider could not be reached.');
        }
        if (!$response->successful()) {
            $code = $response->json('code');
            $code = is_string($code) && in_array($code, ['invalid_parameter', 'missing_parameter', 'unauthorized', 'permission_denied', 'not_enough_credits', 'account_not_active', 'bad_request']) ? $code : 'unspecified';
            $message = strtolower((string) $response->json('message', ''));
            $category = str_contains($message, 'not activated') || str_contains($message, 'not active') ? 'account_approval'
                : (str_contains($message, 'ip address') ? 'ip_authorization' : (str_contains($message, 'sender') ? 'sender_configuration' : 'provider_rejection'));
            Log::warning('Transactional email provider rejected the message.', ['provider' => 'brevo', 'http_status' => $response->status(), 'provider_code' => $code, 'category' => $category]);
            throw new TransportException('The email provider did not accept the message (HTTP '.$response->status().').');
        }
    }
}
