package space.vimobr.updates;
import android.app.job.*;
import java.util.concurrent.Future;
public final class UpdateJob extends JobService {
 private Future<?> task;private int generation;
 @Override public boolean onStartJob(JobParameters p){
  final int g=++generation;
  task=Monitor.EXEC.submit(()->{Monitor.check(getApplicationContext(),false);new android.os.Handler(getMainLooper()).post(()->{if(g==generation)jobFinished(p,false);});});return true;
 }
 @Override public boolean onStopJob(JobParameters p){generation++;if(task!=null)task.cancel(true);return true;}
}