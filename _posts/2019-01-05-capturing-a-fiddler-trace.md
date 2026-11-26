---
title: "Capturing a Fiddler trace"
date: 2019-01-05 13:18:54 -0500
last_modified_at: 2019-01-05 13:21:58 -0500
categories: ["Azure"]
tags: ["Azure", "Support"]
---

A Fiddler trace can be used to view any Http\Https web requests and responses made from your web browser. Capturing this data can be very useful for analyzing errors encountered. To capture a Fiddler trace, follow the steps below.

**How to capture a Fiddler trace**

1. Download Fiddler from [here](https://www.telerik.com/download/fiddler) and install it.
2. Run Fiddler and go to **Tools** -> **Fiddler Options**.
3. On the **HTTPS** page, verify that **Capture HTTPS Connects** is enabled.
4. Verify that **Decrypt HTTPS traffic** is enabled with the **…from all processes** option.

![](/wp-content/uploads/2019/01/Fiddler_1.png){: width="542" height="366" }

5. **NOTE:** If you are in a Federated enviornment, please also check Rules -> Automatically Authenticate.
6. In the very bottom left of the Fiddler application, ensure that you see “Capturing” displayed indicating that Fiddler is capturing traffic.
{: start="5" }

![](/wp-content/uploads/2019/01/Fiddler_2.png){: width="455" height="295" }

7. If Fiddler is not capturing. Choose **File -> Capture Traffic** (Or press F12)
{: start="7" }

![](/wp-content/uploads/2019/01/Fiddler_3.png){: width="323" height="248" }

8. Minimize Fiddler to tray.
9. Replicate the reported issue.
10. Once Complete, you can stop capturing by selecting File -> Capture Traffic again or pressing F12
11. In Fiddler, go to File -> Save -> All Sessions and save the archive to disk.
{: start="8" }

![](/wp-content/uploads/2019/01/Fiddler_4.png){: width="394" height="250" }

12. Save .SAZ file locally and then provide this .SAZ to engineer troubleshooting your issue
13. Once complete, Fiddler can be uninstalled from Windows Control Panel \ Programs and Features \ Uninstall “Progress Telerik Fiddler”
{: start="12" }
