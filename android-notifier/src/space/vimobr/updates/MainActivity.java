package space.vimobr.updates;
import android.Manifest;
import android.app.*;
import android.os.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.provider.Settings;
import android.view.*;
import android.widget.*;
import java.text.DateFormat;
import java.util.Date;
public final class MainActivity extends Activity {
 private TextView status,version,last,permission;private Button check,permissionButton;private boolean busy;
 static final int BG=0xff15121b,INK=0xfff5effa,MUTED=0xffc2b4ce,ACCENT=0xffd5b6ff;
 private int dp(float n){return Math.round(n*getResources().getDisplayMetrics().density);}
 private TextView text(String s,int size,int color){TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(color);return t;}
 private GradientDrawable fill(int color,int stroke){GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(12));d.setStroke(dp(1),stroke);return d;}
 private void gap(LinearLayout l,int h){l.addView(new View(this),new LinearLayout.LayoutParams(1,dp(h)));}
 private Button button(String s){Button b=new Button(this);b.setAllCaps(false);b.setText(s);b.setTextColor(INK);b.setTextSize(15);b.setMinHeight(dp(48));b.setBackground(fill(0xff30253c,0xff624579));return b;}
 @Override public void onCreate(Bundle saved){
  super.onCreate(saved);getWindow().setStatusBarColor(BG);getWindow().setNavigationBarColor(BG);Monitor.channel(this);
  ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackgroundColor(BG);
  LinearLayout page=new LinearLayout(this);page.setOrientation(1);page.setPadding(dp(24),dp(26),dp(24),dp(24));scroll.addView(page);setContentView(scroll);
  ImageView logo=new ImageView(this);logo.setImageResource(R.drawable.app_icon);page.addView(logo,new LinearLayout.LayoutParams(dp(60),dp(60)));
  gap(page,16);TextView title=text("VimoBr Updates",32,INK);title.setTypeface(Typeface.DEFAULT,Typeface.BOLD);page.addView(title);page.addView(text("Acompanhe as publicações do site.",15,MUTED));gap(page,24);
  LinearLayout panel=new LinearLayout(this);panel.setOrientation(1);panel.setPadding(dp(18),dp(18),dp(18),dp(18));panel.setBackground(fill(0xff231b2e,0xff594168));page.addView(panel);
  Switch toggle=new Switch(this);toggle.setText("Monitoramento automático");toggle.setTextColor(INK);toggle.setTextSize(16);toggle.setChecked(Monitor.enabled(this));panel.addView(toggle);
  gap(panel,16);status=text("Verificando versão…",18,ACCENT);status.setTypeface(Typeface.DEFAULT,Typeface.BOLD);panel.addView(status);
  gap(panel,12);version=text("Versão —",14,INK);panel.addView(version);last=text("Última verificação —",13,MUTED);panel.addView(last);gap(page,18);
  check=button("Verificar agora");page.addView(check);check.setOnClickListener(v->runCheck());gap(page,10);
  Button open=button("Abrir VimoBr");page.addView(open);open.setOnClickListener(v->startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(Monitor.SITE))));
  gap(page,20);permission=text("",13,MUTED);page.addView(permission);permissionButton=button("Permitir notificações");page.addView(permissionButton);permissionButton.setOnClickListener(v->askPermission());gap(page,20);
  page.addView(text("Verificações automáticas a cada 15 minutos, sujeitas às restrições de bateria e conexão do Android. Não é necessário manter a tela aberta.",13,MUTED));
  toggle.setOnCheckedChangeListener((v,on)->{Monitor.setEnabled(this,on);if(on)runCheck();else{status.setText("Monitoramento pausado.");refresh();}});
  if(!Monitor.schedule(this))status.setText("Não foi possível agendar.");
  if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED&&!Monitor.prefs(this).getBoolean("asked",false))askPermission();
  runCheck();
 }
 private void askPermission(){
  if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED&&!Monitor.prefs(this).getBoolean("asked",false)){
   Monitor.prefs(this).edit().putBoolean("asked",true).apply();requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},22);
  }else startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));
 }
 private void refresh(){
  SharedPreferences p=Monitor.prefs(this);String v=p.getString("current","");
  version.setText(v.isEmpty()?"Versão —":"Versão "+v.substring(0,Math.min(10,v.length())));
  long t=p.getLong("lastCheck",0);last.setText(t==0?"Última verificação —":"Última verificação: "+DateFormat.getDateTimeInstance(DateFormat.SHORT,DateFormat.SHORT).format(new Date(t)));
  boolean allowed=Monitor.canNotify(this);permission.setText(allowed?"Notificações habilitadas.":"Notificações desativadas no Android.");permissionButton.setVisibility(allowed?View.GONE:View.VISIBLE);
 }
 private void runCheck(){
  if(busy)return;busy=true;check.setEnabled(false);status.setText("Consultando publicação…");
  Monitor.EXEC.execute(()->{String result=Monitor.check(getApplicationContext(),true);runOnUiThread(()->{if(isDestroyed())return;busy=false;check.setEnabled(true);status.setText(result);refresh();});});
 }
 @Override protected void onResume(){super.onResume();if(permission!=null){refresh();if(!busy&&Monitor.enabled(this))runCheck();}}
 @Override public void onRequestPermissionsResult(int r,String[] n,int[] g){super.onRequestPermissionsResult(r,n,g);refresh();runCheck();}
}