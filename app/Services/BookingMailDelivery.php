<?php
namespace App\Services;
use App\Mail\BookingUpdate;
use App\Models\{Booking, BookingMail};
use Illuminate\Support\Facades\{DB, Mail};
class BookingMailDelivery
{
    public static function enabled(): bool
    {
        return config('coworking.email_enabled') && config('mail.default') === 'brevo' && filled(config('services.brevo.key'))
            && filter_var(config('mail.from.address'), FILTER_VALIDATE_EMAIL);
    }
    public function record(Booking $booking, string $event): void
    {
        if (!self::enabled()) return;
        $booking->loadMissing('bookable.space', 'user');
        // Demo/test addresses must never consume real delivery quota.
        if (str_ends_with(strtolower($booking->user->email), '.test')) return;
        BookingMail::firstOrCreate(['booking_id' => $booking->id, 'event' => $event],
            ['recipient' => $booking->user->email, 'payload' => Presenter::booking($booking) + ['demo' => (bool) config('app.demo_catalog')]]);
    }
    public function forBooking(Booking $booking): void
    {
        foreach (BookingMail::where('booking_id', $booking->id)->where('status', 'pending')->orderBy('id')->get() as $mail) $this->deliver($mail->id);
    }
    public function deliver(int $id): void
    {
        if (!self::enabled()) return;
        DB::transaction(function () use ($id) {
            DB::table('booking_mail')->where('id', $id)->update(['attempts' => DB::raw('attempts')]);
            $item = BookingMail::whereKey($id)->lockForUpdate()->firstOrFail();
            if (in_array($item->status, ['sent', 'superseded'])) return;
            if ($item->event === 'confirmed' && Booking::findOrFail($item->booking_id)->status->value === 'cancelled') {
                $item->update(['status' => 'superseded']); return;
            }
            $item->increment('attempts');
            try {
                Mail::to($item->recipient)->send(new BookingUpdate($item->payload, $item->event, $item->pid));
                $item->update(['status' => 'sent', 'sent_at' => now()]);
            } catch (\Throwable) {
                $item->update(['status' => 'failed']);
            }
        });
    }
}
