package cn.sanyu.app;
import android.app.*;
import android.content.*;
import android.os.Build;
import java.util.Calendar;

public class ReminderReceiver extends BroadcastReceiver {
    private static final String ACTION="cn.sanyu.app.DAILY_REMINDER";
    private static PendingIntent alarm(Context c){return PendingIntent.getBroadcast(c,21,new Intent(c,ReminderReceiver.class).setAction(ACTION),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);}
    static void configure(Context c,boolean enabled,String time){c.getSharedPreferences("reminder",0).edit().putBoolean("enabled",enabled).putString("time",time).apply();schedule(c);}
    static void schedule(Context c){
        AlarmManager manager=c.getSystemService(AlarmManager.class);manager.cancel(alarm(c));
        SharedPreferences prefs=c.getSharedPreferences("reminder",0);if(!prefs.getBoolean("enabled",false))return;
        String[] time=prefs.getString("time","21:30").split(":");Calendar next=Calendar.getInstance();next.set(Calendar.HOUR_OF_DAY,Integer.parseInt(time[0]));next.set(Calendar.MINUTE,Integer.parseInt(time[1]));next.set(Calendar.SECOND,0);next.set(Calendar.MILLISECOND,0);if(next.getTimeInMillis()<=System.currentTimeMillis())next.add(Calendar.DATE,1);
        manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next.getTimeInMillis(),alarm(c));
    }
    @Override public void onReceive(Context c,Intent intent){
        if(ACTION.equals(intent.getAction())&&c.getSharedPreferences("reminder",0).getBoolean("enabled",false)){
            NotificationManager manager=c.getSystemService(NotificationManager.class);manager.createNotificationChannel(new NotificationChannel("daily","每日提醒",NotificationManager.IMPORTANCE_DEFAULT));
            if(manager.areNotificationsEnabled()){
                PendingIntent open=PendingIntent.getActivity(c,0,new Intent(c,MainActivity.class),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
                manager.notify(21,new Notification.Builder(c,"daily").setSmallIcon(R.drawable.ic_notification).setContentTitle("三余").setContentText("留一点时间，读今天的一句、一曲、一文。").setContentIntent(open).setAutoCancel(true).build());
            }
        }schedule(c);
    }
}
