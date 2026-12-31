package com.miller.claqueta;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;

/** Android avisa aquí cómo va la actualización; si hace falta, abre su ventana de «¿Instalar?». */
public class Instalacion extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        int estado = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (estado == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent ventana = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (ventana != null) c.startActivity(ventana.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            Principal.avisarActualizacion("");
        } else if (estado != PackageInstaller.STATUS_SUCCESS) {
            Principal.avisarActualizacion(estado == PackageInstaller.STATUS_FAILURE_ABORTED ? "Actualización cancelada." : "No se pudo instalar la actualización.");
        }
    }
}
