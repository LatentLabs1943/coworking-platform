<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void
    {
        Schema::create('booking_mail', function (Blueprint $table) {
            $table->id(); $table->uuid('pid')->unique();
            $table->foreignId('booking_id')->constrained('bookings');
            $table->string('event'); $table->string('recipient'); $table->json('payload');
            $table->string('status')->default('pending'); $table->unsignedInteger('attempts')->default(0);
            $table->timestamp('sent_at')->nullable(); $table->timestamps();
            $table->unique(['booking_id', 'event']);
        });
    }
    public function down(): void { Schema::dropIfExists('booking_mail'); }
};
