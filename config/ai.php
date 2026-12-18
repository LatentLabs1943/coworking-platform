<?php
return [
    'enabled'=>(bool) env('COWORKING_AI_ENABLED',false),
    'free_only'=>(bool) env('COWORKING_AI_FREE_ONLY',false),
    'key'=>env('COWORKING_GEMINI_API_KEY'),
    'daily_limit'=>12,
    'user_daily_limit'=>4,
    'minute_limit'=>2,
];
