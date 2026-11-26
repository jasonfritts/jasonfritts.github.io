---
title: "Capturing a HTTP Archive (HAR) trace"
date: 2019-01-05 13:07:17 -0500
last_modified_at: 2020-04-08 14:19:50 -0500
categories: ["Azure"]
tags: ["Azure", "Support"]
---

A HTTP Archive (HAR) trace can be used to view any Http\Https web requests and responses made from your web browser. HAR traces are useful when you do not want to install a full application like Fiddler, as HAR files can be captured naively using most Web Browsers like Edge, Chrome, or Internet Explorer. Capturing this data can be very useful for analyzing errors encountered. To capture a HAR trace, follow the steps below

##### To generate the HAR file for Internet Explorer

1. Open Internet Explorer and go to the page where the issue is occurring.
2. Press **F12** on your keyboard(or click the gear icon > F12 Developer Tools)
3. Click the **Network** tab.
4. Reproduce the issue that you were experiencing before, while the network requests are being recorded.
5. Once done click the Save button to export as HAR (or press Ctrl+S).

![](/wp-content/uploads/2019/01/HAR_Internet_Explorer.png){: width="687" height="208" }

6. Give the trace a filename and click the Save button which will save it as a .har file .
7. Upload your **HAR file** to your ticket or attach it to your email so that we may analyze it.
{: start="6" }

##### To generate the HAR file for Chrome

1. Open Google Chrome and go to the page where the issue is occurring.
2. From the Chrome menu bar select **View > Developer > Developer Tools** .
3. From the panel opened at the bottom of your screen, select the **Network** tab.
4. Look for a round red Record button ( )) in the upper left corner of the Network tab, and make sure it is red. If it is grey, click it once to start recording.
5. Check the box next to **Preserve log** .
6. Click the Clear button ( )) to clear out any existing logs from the Network tab.
7. Now try to reproduce the issue that you were experiencing before, while the network requests are being recorded.
8. Once you have reproduced the issue, right click anywhere on the grid of network requests, select **Save as HAR with Content** , and save the file to your computer.

![](/wp-content/uploads/2019/01/HAR_Chrome.png){: width="696" height="480" }

9. Upload your HAR file to your ticket or attach it to your email so that we may analyze it.
{: start="9" }

##### To generate the HAR file for Edge

1. Browse to the URL where you are seeing the issue.
2. Navigate to Developer tools (use F12 as a shortcut) and select the “Network” tab.
3. Refresh the page to start capturing the traffic between the browser to the server, or click on a link with which you are seeing the issue. The aim is to reproduce the issue and capture the output.
4. Click on “Export as HAR” followed by Save As… to save the HAR file.

![](/wp-content/uploads/2019/01/HAR_Edge.png){: width="617" height="258" }

##### HAR trace Analysis with Fiddler

A support technician can then analyze this HAR trace using an application like Fiddler.<br><br>The steps for that are using the File -> Import Sessions option in Fiddler and then choosing HTTPArchive as shown below.

![](/wp-content/uploads/2020/04/FiddlerHAR1.png){: width="487" height="387" }

![](/wp-content/uploads/2020/04/FiddlerHAR2-1.png){: width="385" height="166" }
