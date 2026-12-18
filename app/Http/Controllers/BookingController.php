<?php
namespace App\Http\Controllers;
use App\Models\{Booking,Space,Desk,MeetingRoom};
use App\Services\{Access,AvailabilityService,BookingService,Presenter};
use Illuminate\Http\Request;
class BookingController extends Controller
{
    public function index(Request $request)
    {
        $query=Booking::with(['bookable.space', 'paymentOrder', 'feedback']);
        if($request->filled('space_pid')) {
            $space=Space::where('pid',$request->string('space_pid'))->firstOrFail();
            Access::manage($request->user(),$space);
            $query->whereHasMorph('bookable',[Desk::class,MeetingRoom::class],fn($a)=>$a->where('space_id',$space->id));
        } else { $query->where('user_id',$request->user()->id); }
        $page=$query->orderByDesc('start_datetime')->paginate(20);
        return response()->json(['data'=>$page->getCollection()->map(fn($b)=>Presenter::booking($b)),
            'current_page'=>$page->currentPage(),'last_page'=>$page->lastPage()]);
    }
    public function store(Request $request, BookingService $service)
    {
        $data=$request->validate(['type'=>'required|in:desk,meeting_room','resource_pid'=>'required|string|max:64',
            'rate_basis'=>'sometimes|in:hourly,day,month', 'date'=>'required_if:rate_basis,day,month|date_format:Y-m-d',
            'start_datetime'=>'required_if:rate_basis,hourly|required_without:rate_basis|string|max:16','end_datetime'=>'required_if:rate_basis,hourly|required_without:rate_basis|string|max:16',
            'notes'=>'nullable|string|max:1000','request_key'=>'required|uuid']);
        $data['notes']=$data['notes']??null;
        $booking=$service->create($request->user(),$data); $this->deliverMail($booking);
        return response()->json(Presenter::booking($booking),201);
    }
    public function show(Request $request,string $pid)
    {
        $b=Booking::with('bookable.space')->where('pid',$pid)->firstOrFail();
        abort_unless($b->user_id===$request->user()->id || Access::manages($request->user(),$b->bookable->space),403);
        return response()->json(Presenter::booking($b));
    }
    public function cancel(Request $request,string $pid,BookingService $service)
    {
        $booking=$service->cancel($request->user(),Booking::where('pid',$pid)->firstOrFail()); $this->deliverMail($booking);
        return response()->json(Presenter::booking($booking));
    }
    private function deliverMail(Booking $booking): void
    {
        try { app(\App\Services\BookingMailDelivery::class)->forBooking($booking); }
        catch (\Throwable) { \Illuminate\Support\Facades\Log::warning('Booking email processing unavailable; reservation remains saved.'); }
    }
    public function availability(Request $request,AvailabilityService $service)
    {
        $data=$request->validate(['type'=>'required|in:desk,meeting_room','resource_pid'=>'required|string|max:64','date'=>'required|date_format:Y-m-d']);
        $asset=$service->asset($data['type'],$data['resource_pid']);
        Access::view($request->user(),$asset->space);
        return response()->json($service->day($asset,$data['date']));
    }
    public function week(Request $request, AvailabilityService $service)
    {
        $data=$request->validate(['type'=>'required|in:desk,meeting_room','resource_pid'=>'required|string|max:64','date'=>'required|date_format:Y-m-d']);
        $asset=$service->asset($data['type'],$data['resource_pid']); Access::view($request->user(),$asset->space);
        $first=$service->day($asset,$data['date']);
        $days=[$first]; $start=\Carbon\CarbonImmutable::parse($data['date'],AvailabilityService::ZONE);
        $horizon=\Carbon\CarbonImmutable::now(AvailabilityService::ZONE)->startOfDay()->addDays(90);
        for($i=1;$i<7 && $start->addDays($i)->lte($horizon);$i++) $days[]=$service->day($asset,$start->addDays($i)->format('Y-m-d'));
        return response()->json(['timezone'=>AvailabilityService::ZONE,'days'=>$days]);
    }
    public function calendar(Request $request,AvailabilityService $service,\App\Services\CalendarAvailability $calendar)
    {
        $data=$request->validate(['type'=>'required|in:desk,meeting_room','resource_pid'=>'required|string|max:64','start'=>'required|date_format:Y-m-d','end'=>'required|date_format:Y-m-d']);
        $asset=$service->asset($data['type'],$data['resource_pid']);Access::view($request->user(),$asset->space);
        return response()->json($calendar->range($asset,$data['start'],$data['end']))->header('Cache-Control','no-store, private');
    }
    public function passQuote(Request $request, AvailabilityService $service)
    {
        $data=$request->validate(['type'=>'required|in:desk','resource_pid'=>'required|string|max:64','rate_basis'=>'required|in:day,month','date'=>'required|date_format:Y-m-d']);
        $asset=$service->asset($data['type'],$data['resource_pid']); Access::view($request->user(),$asset->space);
        [$start,$end,$quote]=$service->reservation($asset,$data);
        abort_if($service->maintenanceConflict($asset,$start,$end),409,'This pass overlaps scheduled maintenance.');
        abort_if($service->conflicts($asset,$start,$end),409,'This pass overlaps an existing reservation. Try another desk or date.');
        return response()->json($quote);
    }
    public function quote(Request $request,AvailabilityService $service)
    {
        $data=$request->validate(['type'=>'required|in:desk,meeting_room','resource_pid'=>'required|string|max:64',
            'start_datetime'=>'required|string|max:16','end_datetime'=>'required|string|max:16']);
        $asset=$service->asset($data['type'],$data['resource_pid']);
        Access::view($request->user(),$asset->space);
        [$start,$end]=$service->interval($data);
        $quote=$service->quote($asset,$start,$end);
        abort_if($service->maintenanceConflict($asset,$start,$end),409,'This resource has scheduled maintenance during these hours.');
        abort_if($service->conflicts($asset,$start,$end),409,'This time is already reserved.');
        return response()->json($quote);
    }
}
