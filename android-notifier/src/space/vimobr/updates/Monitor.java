package space.vimobr.updates;
import android.Manifest;
import android.app.*;
import android.app.job.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.Build;
import android.net.Uri;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;
import java.util.concurrent.*;
public final class Monitor {
 static final String SITE="https://www.vimobr.space/",CHANNEL="site_updates";
 static final int JOB=8412,NOTICE=8413;
 static final ExecutorService EXEC=Executors.newSingleThreadExecutor();
 static SharedPreferences prefs(Context c){return c.getSharedPreferences("monitor",Context.MODE_PRIVATE);}
 static boolean enabled(Context c){return prefs(c).getBoolean("enabled",true);}
 static void channel(Context c){NotificationChannel ch=new NotificationChannel(CHANNEL,"Atualizações do VimoBr",NotificationManager.IMPORTANCE_HIGH);ch.setDescription("Novas publicações do site.");c.getSystemService(NotificationManager.class).createNotificationChannel(ch);}
 static boolean canNotify(Context c){
  NotificationManager n=c.getSystemService(NotificationManager.class);NotificationChannel ch=n.getNotificationChannel(CHANNEL);
  return (Build.VERSION.SDK_INT<33||c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED)&&n.areNotificationsEnabled()&&ch!=null&&ch.getImportance()!=NotificationManager.IMPORTANCE_NONE;
 }
 static boolean schedule(Context c){
  JobScheduler s=c.getSystemService(JobScheduler.class);
  if(!enabled(c)){s.cancel(JOB);return true;}
  if(s.getPendingJob(JOB)!=null)return true;
  return s.schedule(new JobInfo.Builder(JOB,new ComponentName(c,UpdateJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).setPeriodic(900000L).build())==JobScheduler.RESULT_SUCCESS;
 }
 static void setEnabled(Context c,boolean v){prefs(c).edit().putBoolean("enabled",v).apply();schedule(c);}
 static String readVersion() throws Exception {
  HttpURLConnection h=(HttpURLConnection)new URL(SITE+"site-version.json?_="+System.currentTimeMillis()).openConnection();
  h.setConnectTimeout(8000);h.setReadTimeout(8000);h.setInstanceFollowRedirects(false);h.setUseCaches(false);h.setRequestProperty("Accept","application/json");h.setRequestProperty("Cache-Control","no-cache");
  try{
   if(h.getResponseCode()!=200)throw new IOException("HTTP "+h.getResponseCode());
   ByteArrayOutputStream out=new ByteArrayOutputStream();
   try(InputStream in=h.getInputStream()){byte[] b=new byte[2048];int n;while((n=in.read(b))!=-1){if(out.size()+n>16384)throw new IOException("Resposta grande");out.write(b,0,n);}}
   String v=new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8)).optString("version","");
   if(!v.matches("[a-f0-9]{64}"))throw new IOException("Versão inválida");return v;
  }finally{h.disconnect();}
 }
 static synchronized String check(Context c,boolean manual){
  if(!manual&&!enabled(c))return "Monitoramento pausado.";
  SharedPreferences p=prefs(c);
  try{
   String v=readVersion(),old=p.getString("seen","");
   p.edit().putString("current",v).putLong("lastCheck",System.currentTimeMillis()).commit();
   if(old.isEmpty()){p.edit().putString("seen",v).commit();return "Versão atual registrada.";}
   if(!v.equals(old)){
    channel(c);
    if(enabled(c)&&canNotify(c)){
     Intent i=new Intent(Intent.ACTION_VIEW,Uri.parse(SITE)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
     PendingIntent pi=PendingIntent.getActivity(c,0,i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
     Notification n=new Notification.Builder(c,CHANNEL).setSmallIcon(R.drawable.notification_icon).setContentTitle("VimoBr foi atualizado").setContentText("Nova versão disponível. Toque para abrir o site.").setStyle(new Notification.BigTextStyle().bigText("Uma nova publicação do VimoBr está disponível. Versão "+v.substring(0,8)+".")).setAutoCancel(true).setContentIntent(pi).setColor(0xff8857bd).build();
     c.getSystemService(NotificationManager.class).notify(NOTICE,n);
     p.edit().putString("seen",v).commit();return "Nova versão detectada.";
    }
    return enabled(c)?"Nova versão disponível. Permita notificações.":"Nova versão disponível. Monitoramento pausado.";
   }
   return "O site está atualizado.";
  }catch(Exception e){return "Não foi possível verificar o site. Tente novamente.";}
 }
}