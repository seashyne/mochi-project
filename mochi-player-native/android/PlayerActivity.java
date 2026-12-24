package com.mochi.player.preview;

import android.app.NativeActivity;
import android.os.Bundle;
import android.text.InputType;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.BaseInputConnection;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;

/** Keep the keyboard in the lower part of the screen. All UI is rendered by Rust. */
public final class PlayerActivity extends NativeActivity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        // NativeActivity's surface has no editor options. In landscape a full-screen
        // IME can intercept touches even above the visible keyboard. This view only
        // handles the keyboard connection and delegates key events to NativeActivity.
        View editor = new View(this) {
            @Override
            public boolean checkInputConnectionProxy(View view) {
                // android-activity requests the keyboard through the decor view.
                return view == getRootView();
            }

            @Override
            public InputConnection onCreateInputConnection(EditorInfo info) {
                info.inputType = InputType.TYPE_NULL;
                info.imeOptions = EditorInfo.IME_FLAG_NO_FULLSCREEN
                    | EditorInfo.IME_FLAG_NO_EXTRACT_UI
                    | EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING;
                return new BaseInputConnection(this, false);
            }
        };
        editor.setFocusableInTouchMode(true);
        addContentView(editor, new ViewGroup.LayoutParams(1, 1));
        editor.requestFocus();
    }
}
