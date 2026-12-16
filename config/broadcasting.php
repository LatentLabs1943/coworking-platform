<?php

return [
    'default' => 'pusher',
    'connections' => [
        'pusher' => [
            'driver' => 'pusher',
            'key' => env('PUSHER_APP_KEY') ?: 'disabled',
            'secret' => env('PUSHER_APP_SECRET') ?: 'disabled',
            'app_id' => env('PUSHER_APP_ID') ?: 'disabled',
            'options' => ['cluster' => env('PUSHER_APP_CLUSTER', 'eu'), 'useTLS' => true],
            'client_options' => ['connect_timeout' => 2, 'timeout' => 3],
        ],
    ],
];
