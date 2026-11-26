---
title: "What is the Azure AD service principal “P2P Server” for?"
date: 2019-09-26 21:44:16 -0500
last_modified_at: 2019-09-26 21:58:56 -0500
categories: []
tags: ["AAD", "Azure AD Domain Join", "MS-Organization-P2P-Access", "P2P Server"]
---

The Azure AD support team has received a number of support requests from customers looking for information on a curiously named Enterprise App \ Service Principal found in Azure Active Directory.

The service principal’s name is **“P2P Server”**. Understandably, customers are worried that this may evidence of some type of malware running in their Azure environment.

![](/wp-content/uploads/2019/09/P2PServer-1024x321.png){: width="1024" height="321" }

_P2P Server app as found in Azure AD Enterprise Applications blade_

After some digging and investigation, it was determined that this service principal is automatically registered in Azure AD after a Windows device has been successfully joined to Azure AD. This service principal enables a specific type of certificate based RDP authentication to take place called [PKU2U authentication](https://tools.ietf.org/id/draft-zhu-pku2u-07.html) for DJ++ and AADJ devices. Using this principal, Windows devices that are Azure AD joined will provision device certificates in their computer store with a name matching **“MS-Organization-P2P-Access”** that enables RDP using Azure AD credentials. Via PKI, these certificates trust the tenant root certificate that is registered on the **“P2P Server”** service principal in Azure AD.

Full details on this certificate and how it is used can be referenced in our public doc [https://docs.microsoft.com/en-us/azure/active-directory/devices/faq#qwhat-are-the-ms-organization-p2p-access-certificates-present-on-our-windows-10-devices](https://docs.microsoft.com/en-us/azure/active-directory/devices/faq#qwhat-are-the-ms-organization-p2p-access-certificates-present-on-our-windows-10-devices)

Snippet from this doc below

> **Q**:What are the MS-Organization-P2P-Access certificates present on our Windows 10 devices?
>
> **A:** The MS-Organization-P2P-Access certificates are issued by Azure AD to both, Azure AD joined and hybrid Azure AD joined devices. These certificates are used to enable trust between devices in the same tenant for remote desktop scenarios. One certificate is issued to the device and another is issued to the user. The device certificate is present in `Local Computer\Personal\Certificates` and is valid for one day. This certificate is renewed (by issuing a new certificate) if the device is still active in Azure AD. The user certificate is present in `Current User\Personal\Certificates` and this certificate is also valid for one day, but it is issued on-demand when a user attempts a remote desktop session to another Azure AD joined device. It is not renewed on expiry. Both these certificates are issued using the MS-Organization-P2P-Access certificate present in the `Local Computer\AAD Token Issuer\Certificates`. This certificate is issued by Azure AD during the device registration process.

Hopefully this answers someones questions on the source and purpose of the “P2P Server” service principal in Azure AD and the “MS-Organization-P2P-Access” certificate found on Azure AD joined Windows devices.

Thanks for reading!
