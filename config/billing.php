<?php
return [
    // Separate fictional software prices; neither is a conversion of the other.
    'software_usd_minor' => 900,
    'software_etb_minor' => 90000,
    // Separate USD demonstration rates, not an ETB exchange-rate conversion.
    'reservation_usd_minor' => ['desk'=>['hourly'=>100,'day'=>500,'month'=>6000], 'meeting_room'=>['hourly'=>300]],
    'polar_enabled' => (bool) env('COWORKING_POLAR_ENABLED', false),
    'polar_token' => env('POLAR_SANDBOX_ACCESS_TOKEN'),
    'polar_webhook_secret' => env('POLAR_SANDBOX_WEBHOOK_SECRET'),
    'polar_organization_id' => env('POLAR_SANDBOX_ORGANIZATION_ID'),
    'polar_subscription_product_id' => env('POLAR_SANDBOX_SUBSCRIPTION_PRODUCT_ID'),
    'polar_reservation_product_id' => env('POLAR_SANDBOX_RESERVATION_PRODUCT_ID'),
    'polar_reservations_approved' => (bool) env('POLAR_RESERVATIONS_APPROVED', false),
];
