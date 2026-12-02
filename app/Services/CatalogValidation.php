<?php
namespace App\Services;
use Illuminate\Validation\ValidationException;
class CatalogValidation
{
    public static function hours(array $hours): void
    {
        $days=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
        foreach($hours as $day=>$windows) {
            if(!in_array($day,$days) || !is_array($windows) || count($windows)>3) self::invalid();
            $last='00:00';
            foreach($windows as $w) {
                if(!is_array($w) || !isset($w['open'],$w['close']) || !is_string($w['open']) || !is_string($w['close']) ||
                    !preg_match('/^(?:[01]\d|2[0-3]):(?:00|30)$/D',$w['open']) || !preg_match('/^(?:[01]\d|2[0-3]):(?:00|30)$/D',$w['close']) ||
                    $w['close']<=$w['open'] || $w['open']<$last) self::invalid();
                $last=$w['close'];
            }
        }
    }
    private static function invalid(): never
    {
        throw ValidationException::withMessages(['opening_hours'=>'Use weekday keys with up to three sorted, non-overlapping open/close windows in half-hour increments (00:00–23:30). Empty days are closed.']);
    }
}
