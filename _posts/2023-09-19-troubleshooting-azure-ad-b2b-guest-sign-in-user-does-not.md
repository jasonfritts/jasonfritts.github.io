---
title: "Troubleshooting Azure AD B2B Guest Sign In User Does Not Exist In Tenant Errors AADSTS50020, AADSTS500211, AADSTS50034, AADSTS90072 etc."
date: 2023-09-19 19:01:21 -0500
categories: []
tags: []
slug: troubleshooting-azure-ad-b2b-guest-sign-in-user-does-not-exist-in-tenant-errors-aadsts50020-aadsts500211-aadsts50034-aadsts90072-etc
---

You are here because you have invited an external user to your Entra (formerly Azure AD) tenant via B2B Guest invitations and when signing in to your tenant the external user receives an error such as the following:<br><br>**“User account ‘{_email}’ from identity provider ‘{idp}’ does not exist in tenant ‘{tenant}’ and cannot access the application ‘{appId}'({appName}) in that tenant. The account needs to be added as an external user in the tenant first. Sign out and sign in again with a different Azure Active Directory user account.”<br>**

![](/wp-content/uploads/2023/09/image.png){: width="685" height="801" }

This error comes in various forms of error codes such as any of the following:<br><br>AADSTS16003 <br>AADSTS50020 <br>AADSTS500211 <br>AADSTS50034 <br>AADSTS50177 <br>AADSTS50178 <br>AADSTS51004 <br>AADSTS90072

However, they all mean essentially the same thing. The user who has signed into their own tenant (identified by the “from identity provider X” section of the error) succesfully, is trying to access a resource tenant (identified by the “does not exist in tenant Y” section of the error) and AAD cannot find any Guest user object in tenant Y with a matching proxyAddress.<br><br>**Troubleshooting****Steps**

1. Verify that a user object exists in the resource tenant matching the user name from the error message and note whether Invitation State = `Pending Acceptance` or `Accepted` . If invite is already Accepted, go to step 8.

2. Verify that on the Guest user object found in the resource tenant, that the username from the error message exists as a ProxyAddress `smtp:user@contoso.com`

3. If no user is found in resource tenant, then the user must [be invited](https://learn.microsoft.com/en-us/azure/active-directory/external-identities/add-users-administrator) first

4. If a user is found, but they have no ProxyAddress attribute matching the invited guest, then when the user was invited there may have been a duplicate proxyAddress error. See the following public docs on scenario.

   - [Redemption process limitation with conflicting Contact object](https://learn.microsoft.com/en-us/azure/active-directory/external-identities/redemption-experience#redemption-process-limitation-with-conflicting-contact-object)
   - [External user has a proxyAddress that conflicts with an existing local user](https://learn.microsoft.com/en-us/azure/active-directory/external-identities/troubleshoot#external-user-has-a-proxyaddress-that-conflicts-with-a-proxyaddress-of-an-existing-local-user)
   - [[Guest user object doesn’t have a proxyAddress](https://learn.microsoft.com/en-us/azure/active-directory/external-identities/troubleshoot#the-guest-user-object-doesnt-have-a-proxyaddress)](https://learn.microsoft.com/en-us/azure/active-directory/external-identities/redemption-experience#redemption-process-limitation-with-conflicting-contact-object)
   - [https://learn.microsoft.com/en-us/azure/active-directory/external-identities/redemption-experience#redemption-process-limitation-with-conflicting-contact-object](https://learn.microsoft.com/en-us/azure/active-directory/external-identities/redemption-experience#redemption-process-limitation-with-conflicting-contact-object)[Guest user was invited succesfully but the email attribute isnt populating](https://learn.microsoft.com/en-us/azure/active-directory/external-identities/troubleshoot#a-guest-user-was-invited-successfully-but-the-email-attribute-isnt-populating)

![](/wp-content/uploads/2023/09/2023-09-18_10-20-03.jpg){: width="1024" height="453" }

_Example of a Azure AD B2B guest user who has no ProxyAddress due to conflict with existing contact object_

5. To locate the duplicate proxyAddress in the directory, the admin can query the tenant using Graph Powershell Module
{: start="5" }

```powershell
 # Define the proxyAddress to search for
 $proxyAddress = "user@contoso.com"

 # Get all users and contacts from the Microsoft Graph API
 Get-MgUser -Filter "proxyAddresses/any(p:startswith(p,`'smtp:$proxyAddress`'))"
 Get-MgContact -Filter "proxyAddresses/any(p:startswith(p,`'smtp:$proxyAddress`'))"
```

![](/wp-content/uploads/2023/09/FindContactObject.png){: width="1024" height="582" }

Example of how to use Graph Powershell to find User or Contact object containing proxyAddress

6. Once the object holding the user’s proxyAddress is located, the administrator can delete this user and then reinvite the Guest user to populate the proxyAddress
{: start="6" }

![](/wp-content/uploads/2023/09/ResendInvite.png){: width="1024" height="663" }

Using resend invite to populate ProxyAddress value \ Send direct redemption link

7. Alternatively, the administrator can send the user a direct redemption link via the Resend invitation or asking user to click the Accept invitation link found in invitation email. These links (starting with `https://login.microsoftonline.com/redeem` ) are [direct invite redemption links](https://learn.microsoft.com/en-us/azure/active-directory/external-identities/redemption-experience#redemption-process-through-the-invitation-email) and will not require lookup of proxyAddress in resource tenant.
{: start="7" }

![](/wp-content/uploads/2023/09/redemptionLInk.png){: width="1024" height="584" }

_Copying direct redemption link from resend invite function UX_

![](/wp-content/uploads/2023/09/Inviteemail.png){: width="798" height="725" }

_Invite email also has direct redemption link via “Accept invitaiton” link target_

8. If the guest user does exist AND has a matching proxyAddress but the error still persists, then the guest invitation may have already been accepted (Invite state = `Accepted`) by a user whose home account PUID \ ObjectID has since changed. Usually the user’s home object ID has changed after being recreated since originally accepting invite.<br><br>In this scenario, resource tenant admin will need to [reset redemption state](https://learn.microsoft.com/en-us/azure/active-directory/external-identities/reset-redemption-status) on the guest user so the external user can accept the invite again. See [Check whether guest alternative security id differs from the home tenants net ID](https://learn.microsoft.com/en-us/troubleshoot/azure/active-directory/error-code-aadsts50020-user-account-identity-provider-does-not-exist#verification-option-2-check-whether-the-resource-tenants-guest-alternative-security-id-differs-from-the-home-tenants-user-net-id)
{: start="8" }

PS. You can find some additional troubleshooting steps in the public doc for [Error AADSTS50020 – User account from identity provider does not exist in tenant](https://learn.microsoft.com/en-us/troubleshoot/azure/active-directory/error-code-aadsts50020-user-account-identity-provider-does-not-exist) article<br><br>Thanks for reading and hope it helps someone troubleshoot their B2B sign in failure!
