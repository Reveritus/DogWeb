package ru.fidocat.app;

import android.app.AlertDialog;
import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                getBridge().getWebView().evaluateJavascript(
                    "(function(){" +
                    "  const vis = id => { const el = document.getElementById(id); return el && !el.classList.contains('hidden'); };" +
                    "  const isSplit = document.body.classList.contains('split-v') || document.body.classList.contains('split-h');" +
                    "  if (vis('composeView')) { cancelCompose(); return 'handled'; }" +
                    "  if (vis('readView') && !isSplit) { backFromRead(); return 'handled'; }" +
                    "  if (vis('areaMsgsView') || vis('netmailView') || ['aboutView','helpView','faqView','profileView','areafixView','outboxView','usersView','searchView','scoringView','todoView','customPageView','pagesAdminView'].some(vis)) {" +
                    "    switchTab('areas'); return 'handled';" +
                    "  }" +
                    "  return 'root';" +
                    "})()",
                    result -> {
                        if (result != null && result.contains("handled")) {
                            return;
                        }
                        new AlertDialog.Builder(MainActivity.this)
                            .setTitle("FidoCat")
                            .setMessage("Выйти из программы?")
                            .setPositiveButton("Да", (d, w) -> finish())
                            .setNegativeButton("Нет", null)
                            .show();
                    }
                );
            }
        });
    }
    public void onResume() {
        super.onResume();
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().getSettings().setTextZoom(100);
        }
    }
}
