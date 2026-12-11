<?php

namespace App\Http\Controllers;

use App\Models\MaintenancePeriod;
use App\Services\{Access, AvailabilityService};
use Carbon\CarbonImmutable as Date;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class MaintenanceController extends Controller
{
    public function index(Request $request, AvailabilityService $service)
    {
        $data = $request->validate(['type' => 'required|in:desk,meeting_room', 'resource_pid' => 'required|string|max:64']);
        $asset = $service->asset($data['type'], $data['resource_pid']); Access::manage($request->user(), $asset->space);
        return response()->json($asset->maintenancePeriods()->orderByDesc('starts_at')->limit(100)->get()->map(fn ($period) => $this->present($period)));
    }

    public function store(Request $request, AvailabilityService $service)
    {
        $data = $request->validate(['type' => 'required|in:desk,meeting_room', 'resource_pid' => 'required|string|max:64',
            'starts_at' => 'required|date_format:Y-m-d\TH:i', 'ends_at' => 'required|date_format:Y-m-d\TH:i', 'reason' => 'required|string|max:255']);
        $asset = $service->asset($data['type'], $data['resource_pid']); Access::manage($request->user(), $asset->space);
        $start = Date::createFromFormat('!Y-m-d\TH:i', $data['starts_at'], AvailabilityService::ZONE);
        $end = Date::createFromFormat('!Y-m-d\TH:i', $data['ends_at'], AvailabilityService::ZONE);
        if ($start->lte(Date::now()) || $end->lte($start) || $end->gt(Date::now()->addYear()) || $start->minute % 30 || $end->minute % 30) {
            throw ValidationException::withMessages(['starts_at' => 'Choose future half-hour boundaries, ending within one year.']);
        }
        $period = DB::transaction(function () use ($request, $service, $asset, $start, $end, $data) {
            DB::table($asset->getTable())->where('id', $asset->id)->update(['name' => DB::raw('name')]);
            abort_if($service->conflicts($asset, $start, $end), 409, 'Existing reservations overlap this maintenance period. Resolve them before scheduling maintenance.');
            abort_if($service->maintenanceConflict($asset, $start, $end), 409, 'A maintenance period already covers some of these hours.');
            app(\App\Services\RealtimeUpdates::class)->resource($asset);
            return $asset->maintenancePeriods()->create(['starts_at' => $start->utc(), 'ends_at' => $end->utc(), 'reason' => $data['reason'], 'created_by' => $request->user()->id]);
        }, 5);
        return response()->json($this->present($period), 201);
    }

    public function cancel(Request $request, string $pid)
    {
        $period = MaintenancePeriod::with('resource.space')->where('pid', $pid)->firstOrFail(); Access::manage($request->user(), $period->resource->space);
        DB::transaction(function () use ($period) {
            $asset = $period->resource;
            DB::table($asset->getTable())->where('id', $asset->id)->update(['name' => DB::raw('name')]);
            $period->refresh();
            if (!$period->cancelled_at) {
                $period->update(['cancelled_at' => now()]);
                app(\App\Services\RealtimeUpdates::class)->resource($asset);
            }
        }, 5);
        return response()->json($this->present($period->fresh()));
    }

    private function present(MaintenancePeriod $period): array
    {
        return ['pid' => $period->pid, 'starts_at' => $period->starts_at->setTimezone(AvailabilityService::ZONE)->format('Y-m-d\TH:i'),
            'ends_at' => $period->ends_at->setTimezone(AvailabilityService::ZONE)->format('Y-m-d\TH:i'), 'reason' => $period->reason,
            'cancelled_at' => $period->cancelled_at?->toIso8601String()];
    }
}
