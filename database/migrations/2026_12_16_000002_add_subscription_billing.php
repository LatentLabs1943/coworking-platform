<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void
    {
        Schema::table('payment_orders', function (Blueprint $table) {
            $table->unsignedBigInteger('booking_id')->nullable()->change();
            $table->string('receiver_number')->nullable()->change();
            $table->string('receiver_name')->nullable()->change();
            $table->string('purpose')->default('reservation');
            $table->string('provider')->default('telebirr');
            $table->string('cycle_key')->nullable();
            $table->string('checkout_state')->nullable();
            $table->uuid('checkout_id')->nullable()->unique();
            $table->text('checkout_url')->nullable();
            $table->uuid('product_id')->nullable();
            $table->uuid('provider_order_id')->nullable()->unique();
            $table->timestamp('checkout_expires_at')->nullable();
            $table->timestamp('access_until')->nullable();
            $table->unique(['user_id','purpose','cycle_key']);
        });
        Schema::create('software_subscriptions', function (Blueprint $table) {
            $table->id(); $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->string('provider'); $table->string('status')->default('inactive');
            $table->string('source_key')->unique();
            $table->foreignId('origin_order_id')->nullable()->constrained('payment_orders')->restrictOnDelete();
            $table->uuid('provider_id')->nullable()->unique();
            $table->uuid('customer_id')->nullable();
            $table->timestamp('current_period_end')->nullable();
            $table->timestamp('provider_modified_at')->nullable();
            $table->boolean('cancel_at_period_end')->default(false);
            $table->uuid('refunded_order_id')->nullable();
            $table->uuid('last_paid_order_id')->nullable();
            $table->timestamp('last_paid_order_created_at')->nullable();
            $table->timestamps(); $table->index(['user_id','provider']);
        });
        Schema::create('billing_webhook_receipts', function (Blueprint $table) {
            $table->id(); $table->string('event_id',128)->unique();
            $table->string('event_type',64); $table->char('payload_hash',64); $table->timestamps();
        });
    }
    public function down(): void
    {
        // Preserve nullable columns on rollback: existing subscription invoices have no booking.
        Schema::dropIfExists('billing_webhook_receipts'); Schema::dropIfExists('software_subscriptions');
        Schema::table('payment_orders', function (Blueprint $table) {
            $table->dropUnique(['user_id','purpose','cycle_key']); $table->dropUnique(['checkout_id']); $table->dropUnique(['provider_order_id']);
            $table->dropColumn(['purpose','provider','cycle_key','checkout_state','checkout_id','checkout_url','product_id','provider_order_id','checkout_expires_at','access_until']);
        });
    }
};
