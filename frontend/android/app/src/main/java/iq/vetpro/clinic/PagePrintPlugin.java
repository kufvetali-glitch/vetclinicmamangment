package iq.vetpro.clinic;

import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintAttributes.MediaSize;
import android.print.PrintManager;
import android.webkit.WebView;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Prints the page on screen through Android's print window, which also saves it as a PDF. */
@CapacitorPlugin(name = "PagePrint")
public class PagePrintPlugin extends Plugin {

    /** Sizes printers know by name; anything else is sent as a custom size. */
    private static final MediaSize[] KNOWN = { MediaSize.ISO_A3, MediaSize.ISO_A4, MediaSize.ISO_A5, MediaSize.ISO_A6 };

    @PluginMethod
    public void print(PluginCall call) {
        String name = call.getString("name", "VetClinic");
        int width = mils(call.getDouble("width", 210.0));
        int height = mils(call.getDouble("height", 297.0));
        boolean margins = Boolean.TRUE.equals(call.getBoolean("margins", false));
        boolean duplex = Boolean.TRUE.equals(call.getBoolean("duplex", false));
        getActivity().runOnUiThread(() -> {
            PrintManager manager = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
            if (manager == null) {
                call.reject("Printing is not available on this device");
                return;
            }
            PrintAttributes.Builder options = new PrintAttributes.Builder()
                .setMediaSize(size(width, height))
                .setColorMode(PrintAttributes.COLOR_MODE_COLOR);
            if (!margins) options.setMinMargins(PrintAttributes.Margins.NO_MARGINS);
            if (duplex) options.setDuplexMode(PrintAttributes.DUPLEX_MODE_SHORT_EDGE);
            WebView web = getBridge().getWebView();
            manager.print(name, web.createPrintDocumentAdapter(name), options.build());
            call.resolve();
        });
    }

    /** Millimetres to thousandths of an inch. */
    private static int mils(double mm) {
        return (int) Math.round(mm / 25.4 * 1000);
    }

    private static MediaSize size(int width, int height) {
        for (MediaSize known : KNOWN) {
            if (near(known.getWidthMils(), width) && near(known.getHeightMils(), height)) return known;
            if (near(known.getWidthMils(), height) && near(known.getHeightMils(), width)) return known.asLandscape();
        }
        return new MediaSize("page_" + width + "x" + height, Math.round(width * 0.0254f) + " × " + Math.round(height * 0.0254f) + " mm", width, height);
    }

    private static boolean near(int a, int b) {
        return Math.abs(a - b) <= 60;
    }
}
