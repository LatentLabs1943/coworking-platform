<?php
namespace App\Mail;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\{Content, Envelope, Headers};
class BookingUpdate extends Mailable
{
    public function __construct(public array $details, public string $event, public string $eventId) {}
    public function envelope(): Envelope { return new Envelope(subject: ($this->details['demo'] ? '[DEMO] ' : '').'Reservation '.$this->event.' · '.$this->details['booking_reference']); }
    public function content(): Content { return new Content(view: 'emails.booking'); }
    public function headers(): Headers { return new Headers(text: ['X-Coworking-Event' => $this->eventId]); }
}
