---
title: "Elevating to the Azure AD Joined Device Local Administrator Role with Privileged Identity Management (PIM)"
date: 2022-10-23 12:41:31 -0500
last_modified_at: 2022-10-23 12:41:36 -0500
categories: []
tags: []
slug: elevating-to-the-azure-ad-joined-device-local-administrator-role-with-privileged-identity-management-pim
---

After troubleshooting a number of cases on issues elevating to the Azure AD Joined Device Local Administrator Role with Privileged Identity Management (PIM), I want to explain how to immediately utilize this role on a AAD Joined Device so you can utilize the Local Administrator role on that device.

The number one reason you may not have Local Administrator privileges after elevating to this role using PIM is that you are still using a cached **Primary Refresh Token (PRT)** on the local device. If you have an active PRT (check with command prompt -> **dsregcmd /status** ) that was issued prior to your PIM elevation (check the **AzureAdPrtUpdateTime** attribute) , then you won’t see the benefits of your newly elevated role until that PRT cache expires. Which as per [How is a PRT renewed?](https://learn.microsoft.com/en-us/azure/active-directory/devices/concept-primary-refresh-token#how-is-a-prt-renewed) is only every **4 hours**

The requirement to utilize your newly elevated role is to obtain a **new** Primary Refresh Token (PRT). So if you don’t want to wait for 4 hours to have your PRT refreshed, here are the steps to ensure you obtain a new PRT and immediately receive Local Administrator privileges on your AAD Joined Device.

## Elevation Steps

1. Using Privlieged Identity Management, activate your eligible Azure AD Joined Device Local Administrator Role.
2. Browse to PIM blade -> My roles and verify this role shows up under the **Active assignments** tab:

![](/wp-content/uploads/2022/10/image-2048x355.png){: width="1024" height="177" }

_PIM -> My Roles -> Active Assignments_

3. Additionally, browse to PIM -> My audit history -> And note the exact timestamp of the time your “Add member to role completed (PIM activation)” activity occured.
{: start="3" }

![](/wp-content/uploads/2022/10/image-1-2048x341.png){: width="1024" height="170" }

_PIM -> My Audit History -> Add member to role completed (PIM activation) timestamp_

4. Now you can login to your Windows client machine and check to see if you have Local Administrator permissions or not. To do this, open a Windows Command Prompt (start -> run -> cmd) and run the cmd **whoami /all** check if you show as a member of the **BUILTIN\Administrators** group or not under Group Information. In this example, as I am using a cached PRT obtained prior to PIM elevation, I am NOT showing as a Local Administrator
{: start="4" }

![](/wp-content/uploads/2022/10/image-2.png){: width="1000" height="681" }

_Command Prompt -> whoami /all -> no listing for BUILTIN\Administrators_

5. Since I need a fresh PRT to see my new role, I will run the command **dsregcmd /refreshprt** , this command will schedule a refresh of my PRT.
{: start="5" }

![](/wp-content/uploads/2022/10/image-3.png){: width="481" height="94" }

_Command Prompt -> dsregcmd /refreshprt_

6. After running this command, I suggest waiting for ~ 1-2 minutes to allow the refresh to occur.
7. After waiting 1-2 minutes, Logout of your Windows session.
8. Now, Log back in to your Windows session to utilize your new PRT
9. Check again if you now have Local Administrator permissions by running **whoami /all** and locating the new entry for the **BUILTIN\Administrators** group.
{: start="6" }

![](/wp-content/uploads/2022/10/image-4.png){: width="1024" height="315" }

_Command Prompt -> whoami /all -> BUILTIN\Administrators now listed_

Hope this helps someone!
