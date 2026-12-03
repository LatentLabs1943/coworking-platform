<?php

namespace App\Mail;

use Illuminate\Support\Facades\Http;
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
        $payload = ['sender' => ['email' => $sender->getAddress(), 'name' => $sender->getName()],
            'to' => array_map(fn ($address) => ['email' => $address->getAddress(), 'name' => $address->getName()], $email->getTo()),
            'subject' => $email->getSubject()];
        if ($email->getHtmlBody()) $payload['htmlContent'] = $email->getHtmlBody();
        if ($email->getTextBody()) $payload['textContent'] = $email->getTextBody();
        if ($header = $email->getHeaders()->get('X-Coworking-Event')) $payload['headers'] = ['IdempotencyKey' => $header->getBodyAsString()];
        try {
            $response = Http::connectTimeout(3)->timeout(10)->withHeaders(['api-key' => $key])->acceptJson()->post('https://api.brevo.com/v3/smtp/email', $payload);
        } catch (\Throwable) {
            // Provider responses and request objects may contain personal data or credentials.
            throw new TransportException('The email provider could not be reached.');
        }
        if (!$response->successful()) throw new TransportException('The email provider did not accept the message (HTTP '.$response->status().').');
    }
}
