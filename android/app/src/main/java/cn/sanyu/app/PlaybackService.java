package cn.sanyu.app;
import android.app.*;
import android.content.*;
import android.media.*;
import android.media.session.*;
import android.net.Uri;
import android.os.*;
import org.json.JSONObject;
import java.util.concurrent.*;

/** One player; generation guards cancel stale resolution and MediaPlayer callbacks. */
public class PlaybackService extends Service {
 static PlaybackService instance;
 static long latestCommand=0;
 static long userCommand(){return ++latestCommand;}
 private MediaPlayer player;private MediaSession session;private AudioManager audio;private AudioFocusRequest focus;private AudioResolver resolver;private AudioResolver.Request request;
 private final ExecutorService worker=Executors.newFixedThreadPool(2);private final Handler handler=new Handler(Looper.getMainLooper());
 private JSONObject track;private String status="idle",error="",errorStage="",phase="resolve";
 private boolean ready=false,wantsPlay=false,resumeAfterFocus=false,everPlayed=false;
 private long generation=0,sequence=0,startedAt=0,lastProgressAt=0,bufferStarted=0,resolutionMs=0,startupMs=0,bufferedMs=0,sourceExpiresAt=0;
 private int recoveries=0;private double time=0,duration=0,lastProgress=0;private Runnable deadlineTask;
 private final Runnable tick=new Runnable(){public void run(){capture();long now=System.currentTimeMillis();
  if(wantsPlay&&ready){if(time>lastProgress+.05){if(!everPlayed)startupMs=now-startedAt;everPlayed=true;cancelDeadline();lastProgress=time;lastProgressAt=now;setStatus("playing");}
   if(everPlayed&&(("buffering".equals(status)&&now-bufferStarted>=12000)||("playing".equals(status)&&now-lastProgressAt>=12000)))recover();}
  publish();handler.postDelayed(this,500);}};
 private final BroadcastReceiver noisy=new BroadcastReceiver(){public void onReceive(Context c,Intent i){userCommand();pause();}};
 @Override public void onCreate(){super.onCreate();instance=this;resolver=new AudioResolver(this);audio=getSystemService(AudioManager.class);
  focus=new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build()).setOnAudioFocusChangeListener(change->{
   if(change==AudioManager.AUDIOFOCUS_GAIN){if(resumeAfterFocus){resumeAfterFocus=false;resume(false);}}
   else if(change==AudioManager.AUDIOFOCUS_LOSS_TRANSIENT||change==AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK){boolean active=wantsPlay;pause();resumeAfterFocus=active;}
   else if(change==AudioManager.AUDIOFOCUS_LOSS)pause();},handler).build();
  getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("music","音乐播放",NotificationManager.IMPORTANCE_LOW));
  session=new MediaSession(this,"Sanyu");session.setCallback(new MediaSession.Callback(){
   @Override public void onPlay(){userCommand();resume(true);}@Override public void onPause(){userCommand();pause();}
   @Override public void onStop(){userCommand();pause();stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();}@Override public void onSeekTo(long ms){seek(ms/1000.0);}});session.setActive(true);
  if(Build.VERSION.SDK_INT>=33)registerReceiver(noisy,new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),Context.RECEIVER_NOT_EXPORTED);else registerReceiver(noisy,new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY));handler.post(tick);
 }
 @Override public int onStartCommand(Intent intent,int flags,int startId){if(intent==null){stopSelf();return START_NOT_STICKY;}
  switch(String.valueOf(intent.getAction())){
   case "play":
    if(intent.getLongExtra("command",-1)!=latestCommand){if(track==null){startForeground(7,notification());stopSelf();}break;}
    try{JSONObject next=new JSONObject(intent.getStringExtra("track"));boolean same=track!=null&&next.getString("id").equals(track.optString("id"));
     if(!same){capture();releasePlayer();track=next;time=0;duration=next.optDouble("duration",0);everPlayed=false;}else if("ended".equals(status))time=0;resume(true);
    }catch(Exception e){fail("曲目暂时无法加载。","request");}break;
   case "pause":userCommand();pause();break;case "resume":userCommand();resume(true);break;case "stop":userCommand();pause();stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();break;
  }return START_NOT_STICKY;
 }
 private void begin(boolean recovery){capture();releasePlayer();wantsPlay=true;error="";errorStage="";setStatus(recovery?"reconnecting":"connecting");startForeground(7,notification());
  phase="resolve";everPlayed=false;final long id=generation;request=new AudioResolver.Request(System.currentTimeMillis()+20000);final AudioResolver.Request job=request;final long resolveStarted=System.currentTimeMillis();
  deadlineTask=()->{if(id==generation&&wantsPlay)fail(recovery?"暂时无法恢复播放，点按重试。":"音源连接超时，点按重试。",phase);};handler.postDelayed(deadlineTask,20000);final JSONObject item=track;
  worker.execute(()->{try{AudioResolver.Resolved source=resolver.resolve(item,job);handler.post(()->{
   if(id!=generation||!wantsPlay||job.cancelled)return;resolutionMs=System.currentTimeMillis()-resolveStarted;phase="prepare";sourceExpiresAt=source.expiresAt;
   try{player=new MediaPlayer();final MediaPlayer p=player;
    p.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());p.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);
    p.setOnPreparedListener(value->{if(!current(id,p))return;ready=true;duration=p.getDuration()/1000.0;
     if(Math.abs(duration-item.optDouble("duration",duration))>Math.max(5,item.optDouble("duration",duration)*.03)){fail("音频时长与原曲不符，已停止播放。","duration");return;}
     if(time>0&&time<duration)p.seekTo((long)(time*1000),MediaPlayer.SEEK_CLOSEST);else startPrepared(id,p);});
    p.setOnSeekCompleteListener(value->{if(!current(id,p))return;capture();lastProgress=time;lastProgressAt=System.currentTimeMillis();if(wantsPlay&&!p.isPlaying())startPrepared(id,p);publish();});
    p.setOnCompletionListener(value->{if(!current(id,p))return;cancelDeadline();time=duration;wantsPlay=false;resumeAfterFocus=false;setStatus("ended");audio.abandonAudioFocusRequest(focus);publish();stopForeground(STOP_FOREGROUND_REMOVE);});
    p.setOnErrorListener((value,what,extra)->{if(current(id,p)&&wantsPlay){if(everPlayed)recover();else fail("音频暂时无法播放，点按重试。","media");}return true;});
    p.setOnInfoListener((value,what,extra)->{if(current(id,p)&&wantsPlay&&ready){if(what==MediaPlayer.MEDIA_INFO_BUFFERING_START)setStatus("buffering");else if(what==MediaPlayer.MEDIA_INFO_BUFFERING_END){setStatus("playing");lastProgressAt=System.currentTimeMillis();}publish();}return false;});
    worker.execute(()->{try{p.setDataSource(this,Uri.parse(source.url),source.headers);handler.post(()->{if(!current(id,p)||!wantsPlay)return;try{p.prepareAsync();publish();}catch(Exception e){fail("音频暂时无法播放，点按重试。","prepare");}});}catch(Exception e){handler.post(()->{if(current(id,p)&&wantsPlay)fail("音频暂时无法播放，点按重试。","prepare");});}});
   }catch(Exception e){if(id==generation)fail("音频暂时无法播放，点按重试。","prepare");}
  });}catch(Exception e){handler.post(()->{if(id==generation&&wantsPlay)fail(e.getMessage()!=null&&e.getMessage().matches("[\\p{IsHan}，。；、]+")?e.getMessage():"音源连接失败，点按重试。","resolve");});}});publish();
 }
 private boolean current(long id,MediaPlayer p){return id==generation&&p==player;}
 private void startPrepared(long id,MediaPlayer p){if(!current(id,p)||!wantsPlay)return;
  if(audio.requestAudioFocus(focus)!=AudioManager.AUDIOFOCUS_REQUEST_GRANTED){pause();error="其他应用正在使用音频，请稍后播放。";publish();return;}
  try{p.start();if(everPlayed)setStatus("playing");lastProgress=time;lastProgressAt=System.currentTimeMillis();error="";startForeground(7,notification());publish();}catch(Exception e){fail("播放未能继续，点按重试。","start");}
 }
 private void recover(){if(!wantsPlay)return;if(recoveries>=1){fail("网络缓冲超时，点按从这里重试。","buffer");return;}recoveries++;begin(true);}
 void resume(boolean manual){if(track==null){stopSelf();return;}resumeAfterFocus=false;wantsPlay=true;
  if(manual){recoveries=0;startedAt=System.currentTimeMillis();resolutionMs=0;startupMs=0;bufferedMs=0;}
  if("ended".equals(status)){time=0;everPlayed=false;if(ready)try{player.seekTo(0);}catch(Exception ignored){}}
  if(player!=null&&ready&&System.currentTimeMillis()<sourceExpiresAt){everPlayed=false;setStatus("connecting");cancelDeadline();final long id=generation;deadlineTask=()->{if(id==generation&&wantsPlay)fail("恢复播放超时，请重试。","start");};handler.postDelayed(deadlineTask,20000);startPrepared(id,player);}else begin(false);
 }
 void pause(){capture();wantsPlay=false;resumeAfterFocus=false;cancelDeadline();if(request!=null)request.cancel();if(!ready)releasePlayer();else try{player.pause();}catch(Exception ignored){}
  if(!"error".equals(status)&&!"ended".equals(status))setStatus("paused");audio.abandonAudioFocusRequest(focus);publish();getSystemService(NotificationManager.class).notify(7,notification());stopForeground(STOP_FOREGROUND_DETACH);
 }
 void seek(double seconds){if(!Double.isFinite(seconds)||track==null)return;time=Math.max(0,Math.min(duration,seconds));lastProgress=time;lastProgressAt=System.currentTimeMillis();
  if(player!=null&&ready)try{player.seekTo((long)(time*1000),MediaPlayer.SEEK_CLOSEST);}catch(Exception e){fail("暂时无法跳转进度，请重试。","seek");}publish();}
 private void fail(String message,String stage){capture();releasePlayer();wantsPlay=false;resumeAfterFocus=false;setStatus("error");error=message;errorStage=stage;audio.abandonAudioFocusRequest(focus);publish();stopForeground(STOP_FOREGROUND_REMOVE);}
 private void cancelDeadline(){if(deadlineTask!=null){handler.removeCallbacks(deadlineTask);deadlineTask=null;}}
 private void releasePlayer(){generation++;cancelDeadline();if(request!=null){request.cancel();request=null;}ready=false;if(player!=null){player.release();player=null;}}
 private void setStatus(String next){long now=System.currentTimeMillis();if("buffering".equals(status)&&!"buffering".equals(next)&&bufferStarted>0){bufferedMs+=now-bufferStarted;bufferStarted=0;}if("buffering".equals(next)&&!"buffering".equals(status))bufferStarted=now;status=next;}
 private void capture(){if(player!=null&&ready)try{time=player.getCurrentPosition()/1000.0;duration=player.getDuration()/1000.0;}catch(Exception ignored){}}
 static JSONObject snapshot(){PlaybackService s=instance;JSONObject result=new JSONObject();try{if(s!=null)s.capture();result.put("track",s==null||s.track==null?JSONObject.NULL:s.track).put("status",s==null?"idle":s.status).put("time",s==null?0:s.time).put("duration",s==null?0:s.duration).put("error",s==null?"":s.error).put("command",latestCommand);
  if(s!=null)result.put("sequence",++s.sequence).put("metrics",new JSONObject().put("resolutionMs",s.resolutionMs).put("startupMs",s.startupMs).put("bufferedMs",s.bufferedMs+(s.bufferStarted>0?System.currentTimeMillis()-s.bufferStarted:0)).put("recoveryCount",s.recoveries).put("errorStage",s.errorStage));}catch(Exception ignored){}return result;}
 private boolean active(){return wantsPlay&&!("ended".equals(status)||"error".equals(status));}
 private void publish(){MainActivity.audioEvent(snapshot());if(session==null)return;int code="playing".equals(status)?PlaybackState.STATE_PLAYING:active()?PlaybackState.STATE_BUFFERING:"paused".equals(status)?PlaybackState.STATE_PAUSED:"error".equals(status)?PlaybackState.STATE_ERROR:PlaybackState.STATE_STOPPED;
  session.setPlaybackState(new PlaybackState.Builder().setActions(PlaybackState.ACTION_PLAY|PlaybackState.ACTION_PAUSE|PlaybackState.ACTION_PLAY_PAUSE|PlaybackState.ACTION_STOP|PlaybackState.ACTION_SEEK_TO).setState(code,(long)(time*1000),"playing".equals(status)?1:0).build());
  if(track!=null)session.setMetadata(new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE,track.optString("title")).putString(MediaMetadata.METADATA_KEY_ARTIST,track.optString("artist")).putLong(MediaMetadata.METADATA_KEY_DURATION,(long)(duration*1000)).build());
 }
 private PendingIntent command(String action){return PendingIntent.getService(this,action.hashCode(),new Intent(this,PlaybackService.class).setAction(action),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);}
 private Notification notification(){boolean active=active();PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  return new Notification.Builder(this,"music").setSmallIcon(R.drawable.ic_notification).setContentTitle(track==null?"三余":track.optString("title")).setContentText(track==null?"一曲":track.optString("artist")).setContentIntent(open).setVisibility(Notification.VISIBILITY_PUBLIC).setOnlyAlertOnce(true).setOngoing(active)
   .addAction(new Notification.Action.Builder(active?android.R.drawable.ic_media_pause:android.R.drawable.ic_media_play,active?"暂停":"播放",command(active?"pause":"resume")).build())
   .addAction(new Notification.Action.Builder(android.R.drawable.ic_menu_close_clear_cancel,"停止",command("stop")).build()).setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0)).build();
 }
 @Override public void onDestroy(){handler.removeCallbacksAndMessages(null);releasePlayer();worker.shutdownNow();audio.abandonAudioFocusRequest(focus);session.release();unregisterReceiver(noisy);instance=null;MainActivity.audioEvent(snapshot());super.onDestroy();}
 @Override public IBinder onBind(Intent intent){return null;}
}
