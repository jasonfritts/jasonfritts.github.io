---
title: "What is “Microsoft Substrate Management” and why is it creating users in my tenant?"
date: 2020-08-04 17:13:29 -0500
last_modified_at: 2021-05-26 13:58:55 -0500
categories: []
tags: []
slug: what-is-microsoft-substrate-management-and-why-is-it-creating-users-in-my-tenant
---

We have received a few cases in AAD Audit Log support topic around AAD audit logs showing a service principal named **“Microsoft Substrate Management”** has created users in their AAD tenant and they have no idea who this principal is.<br><br>**UPDATE:**<br>If you have other unknown principals showing up in your AAD logs and you would like to verify they are Microsoft 1st party principals please use the Feedback sections of the below articles

[Unknown Actors in AAD Audit Reports](https://docs.microsoft.com/en-us/troubleshoot/azure/active-directory/unknown-actors-in-audit-reports)<br>[Verify first-party Microsoft applications in sign-in reports](https://docs.microsoft.com/en-us/troubleshoot/azure/active-directory/verify-first-party-apps-sign-in)

You can find this service principal in your tenant using AzureADPreview Powershell module and the following cmd:

```powershell
Get-AzureADServicePrincipal -Filter "DisplayName eq 'Microsoft Substrate Management'" | fl *
```

Where you should be able to confirm this is a 1st Party principal (PublisherName = Microsoft Services) with AppID = 98db8bd6-0cc0-4e67-9de5-f187f1cd1b41

![](/wp-content/uploads/2020/08/image.png){: width="743" height="385" }

After investigation, it was determined that the “Microsoft Substrate Management” service principal **is a 1st party service principal used by Exchange Online during dual write operations to AAD.** When for example a mailbox is created directly in Exchange Online, this service principal may show up in your audit logs as the actor who created the user account the mailbox will be assigned to.<br><br>More information on dual write operations in Exchange Online can be referenced at [https://techcommunity.microsoft.com/t5/exchange-team-blog/exchange-online-improvements-to-accelerate-replication-of/ba-p/837218](https://techcommunity.microsoft.com/t5/exchange-team-blog/exchange-online-improvements-to-accelerate-replication-of/ba-p/837218)<br><br>For a better picture of the actor who initiated the request in Exchange Online, you will need to search the Office 365 Unified Audit Log in the timeframe of the activity via steps mentioned in the following articles:<br>[https://docs.microsoft.com/en-us/office365/securitycompliance/search-the-audit-log-in-security-and-compliance#search-the-audit-log](https://docs.microsoft.com/en-us/office365/securitycompliance/search-the-audit-log-in-security-and-compliance#search-the-audit-log)<br><br>Hope this helps someone!
