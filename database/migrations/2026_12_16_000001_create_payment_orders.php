<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('payment_orders', function (Blueprint $table) {
            $table->id(); $table->uuid('pid')->unique();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->foreignId('booking_id')->unique()->constrained()->restrictOnDelete();
            $table->unsignedBigInteger('amount_minor'); $table->string('currency', 3)->default('ETB');
            $table->string('status')->default('unpaid');
            $table->string('receiver_number'); $table->string('receiver_name');
            $table->string('verified_reference', 14)->nullable()->unique();
            $table->timestamp('paid_at')->nullable(); $table->timestamps();
        });
    }
    public function down(): void { Schema::dropIfExists('payment_orders'); }
};
