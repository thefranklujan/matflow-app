import type { CapacitorConfig } from "@capacitor/cli";

// The device beta can only load the dedicated preview branch. Never take an
// arbitrary server URL from the environment into a native WebView.
const targets = {
  production: "https://app.mymatflow.com",
  testflight: "https://matflow-app-git-codex-matflow-testflight-craftedkitchens.vercel.app",
  simulator: "https://localhost:4312",
};
const target = process.env.MATFLOW_IOS_TARGET ?? "production";
if (target !== "production" && target !== "testflight" && target !== "simulator") {
  throw new Error("Unknown MatFlow iOS target");
}

const config: CapacitorConfig = {
  appId: "com.craftedsystems.matflow",
  appName: "MatFlow",
  server: {
    url: targets[target],
    errorPath: "index.html",
    cleartext: false,
    androidScheme: "https",
  },
  ios: {
    contentInset: "always",
    backgroundColor: "#0a0a0a",
    webContentsDebuggingEnabled: false,
    // Server-authoritative native detection: appended to the WebView
    // User-Agent so middleware can identify the iOS shell on the first byte
    // of every request and keep it student-only (App Store 3.1.1 / 2.1(b)).
    appendUserAgent: "MatFlowNative",
  },
  android: {
    backgroundColor: "#0a0a0a",
    webContentsDebuggingEnabled: false,
    allowMixedContent: false,
    appendUserAgent: "MatFlowNative",
  },
  plugins: {
    SplashScreen: {
      // LaunchScreen.storyboard is now a plain black rectangle — the
      // branded animation plays in the web view once it loads. Keep the
      // native splash on just long enough to cover the webview handoff,
      // with a fast fade so the transition into the JS animation is
      // invisible to the user.
      launchShowDuration: 0,
      launchAutoHide: true,
      launchFadeOutDuration: 200,
      backgroundColor: "#0a0a0a",
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
  },
};

export default config;
