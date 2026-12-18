<?php
return [
    // No production money movement is authorized for this portfolio demonstration.
    'telebirr_enabled' => (bool) env('COWORKING_TELEBIRR_ENABLED', false),
    'links_api_key' => env('LINKS_ET_API_KEY'),
    'receiver_number' => env('TELEBIRR_RECEIVER_NUMBER'),
    'receiver_name' => env('TELEBIRR_RECEIVER_NAME'),
];
