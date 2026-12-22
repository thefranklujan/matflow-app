import UIKit
import Capacitor
import OneSignalFramework

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate, OSNotificationClickListener {

    var window: UIWindow?

    // A TestFlight install may replace the live app on the same phone.
    // Do not link a test identity to the live notification service.
    private let usesLiveServer: Bool = {
        guard let url = Bundle.main.url(forResource: "capacitor.config", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let config = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let server = config["server"] as? [String: Any] else { return false }
        return server["url"] as? String == "https://app.mymatflow.com"
    }()

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        guard usesLiveServer else { return true }
        #if DEBUG
        OneSignal.Debug.setLogLevel(.LL_VERBOSE)
        #endif
        OneSignal.initialize("ca291bda-c85e-4be3-9127-599c362268d9", withLaunchOptions: launchOptions)

        // The student chooses whether to enable alerts in NotificationSettings.
        // Intercept notification clicks so we can route the user to the relevant
        // in-app screen instead of opening Safari.
        OneSignal.Notifications.addClickListener(self)

        return true
    }

    // MARK: - OSNotificationClickListener

    func onClick(event: OSNotificationClickEvent) {
        // Prefer launchURL (set by server push `url` field) — it's an absolute
        // https URL pointing at app.mymatflow.com. Load it into the Capacitor
        // webview so the user stays inside the app.
        if usesLiveServer, let launchURL = event.result.url, let url = URL(string: launchURL),
           url.scheme?.lowercased() == "https", url.host?.lowercased() == "app.mymatflow.com",
           url.user == nil, url.password == nil, url.port == nil || url.port == 443,
           let vc = window?.rootViewController as? CAPBridgeViewController {
            DispatchQueue.main.async {
                vc.webView?.load(URLRequest(url: url))
            }
        }
    }

    func applicationWillResignActive(_ application: UIApplication) {}
    func applicationDidEnterBackground(_ application: UIApplication) {}
    func applicationWillEnterForeground(_ application: UIApplication) {}
    func applicationDidBecomeActive(_ application: UIApplication) {}
    func applicationWillTerminate(_ application: UIApplication) {}

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }
}
