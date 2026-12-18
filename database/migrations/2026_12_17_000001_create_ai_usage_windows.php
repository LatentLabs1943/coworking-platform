<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void
    {
        Schema::create('ai_usage_windows',function (Blueprint $table) {
            $table->string('key',120)->primary();
            $table->unsignedSmallInteger('used')->default(0);
            $table->timestamp('expires_at')->index();
        });
    }
    public function down(): void { Schema::dropIfExists('ai_usage_windows'); }
};
