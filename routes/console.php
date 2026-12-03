<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

\Illuminate\Support\Facades\Artisan::command('coworking:create-user {email} {--role=member} {--name=}', function () {
    $role=$this->option('role');
    if(!in_array($role,['member','space_manager','admin'])) { $this->error('Choose member, space_manager or admin.'); return 1; }
    $email=strtolower($this->argument('email'));
    if(!filter_var($email,FILTER_VALIDATE_EMAIL) || \App\Models\User::where('email',$email)->exists()) { $this->error('Use a valid, unused email address.'); return 1; }
    $name=$this->option('name') ?: $this->ask('Name');
    $password=$this->secret('Password (at least 12 characters)');
    if(mb_strlen($password??'')<12 || $password!==$this->secret('Confirm password')) { $this->error('Passwords must match and contain at least 12 characters.'); return 1; }
    $user=\App\Models\User::create(['name'=>$name,'email'=>$email,'password'=>$password]);
    $user->forceFill(['role'=>$role])->save();
    $this->info('Account created. Sign in through the website.');
})->purpose('Provision a member, assigned manager or administrator through an operator-only terminal');

Artisan::command('coworking:retry-mail {--limit=20}', function () {
    if (!\App\Services\BookingMailDelivery::enabled()) { $this->error('Configure the verified HTTPS email sender first.'); return 1; }
    $items=\App\Models\BookingMail::whereIn('status',['pending','failed'])->orderBy('id')->limit(max(1,min(100,(int)$this->option('limit'))))->get();
    foreach($items as $item) app(\App\Services\BookingMailDelivery::class)->deliver($item->id);
    $this->info('Processed '.$items->count().' outbox entries. Inspect the administrator delivery panel for provider acceptance.');
})->purpose('Retry a bounded batch of unsent booking notifications with the configured provider');
