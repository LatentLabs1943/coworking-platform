<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('booking_feedback',function(Blueprint $table){
            $table->id();$table->uuid('pid')->unique();
            $table->foreignId('booking_id')->unique()->constrained('bookings');
            $table->unsignedTinyInteger('rating');$table->text('comment');
            $table->boolean('ai_consent')->default(false);
            $table->string('sentiment',16)->nullable();$table->json('evidence')->nullable();
            $table->string('analysis_model')->nullable();$table->timestamp('analyzed_at')->nullable();
            $table->timestamps();
        });
    }
    public function down(): void { Schema::dropIfExists('booking_feedback'); }
};
