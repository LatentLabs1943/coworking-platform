<?php

return [
    'default' => 'reverb',
    'connections' => [
        'reverb' => [
            'driver' => 'reverb',
            'key' => env('REVERB_APP_KEY') ?: 'disabled',
            'secret' => env('REVERB_APP_SECRET') ?: 'disabled',
            'app_id' => env('REVERB_APP_ID') ?: 'disabled',
            // Signed publishing stays on loopback; browsers use the public TLS edge.
            'options' => ['host' => '127.0.0.1', 'port' => 8080, 'scheme' => 'http', 'useTLS' => false],
            'client_options' => ['connect_timeout' => 2, 'timeout' => 3],
        ],
    ],
];
