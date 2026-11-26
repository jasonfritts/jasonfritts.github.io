---
title: "Configuring Azure AD B2B Direct Federation with GSuite"
date: 2020-07-16 20:45:27 -0500
last_modified_at: 2022-11-17 08:14:41 -0500
categories: []
tags: []
---

The following are my notes for setting up **SAML/WS-Fed identity provider (IdP) federation for Guest users** (formerly known as Azure AD B2B Direct Federation) with a GSuite domain. The official documentation can be referenced at [https://docs.microsoft.com/en-us/azure/active-directory/b2b/direct-federation](https://docs.microsoft.com/en-us/azure/active-directory/b2b/direct-federation). <br><br>**UPDATE**

A couple key points to highlight before you begin configuring **[SAML/WS-Fed identity provider (IdP) federation for Guest users](https://docs.microsoft.com/en-us/azure/active-directory/b2b/direct-federation)** , please review the different federation scenarios on [Azure AD and GSuite Federation Scenario Notes](/2022/11/12/azure-ad-and-gsuite-federation-scenarios/) before beginning to verify this configuration is right for your scenario.

- This feature has been renamed to **SAML/WS-Fed identity provider (IdP) federation for Guest users**.
- This guide is for configuring a federation relationship with a GSuite domain so that you can **invite B2B Guest users to your AAD tenant when those users do not have their own Azure AD work\school accounts**. It is **NOT** intended for configuring a SAML federated domain in your Azure AD tenant for SAML Authentication of your **own** GSuite users. For that process review [Scenario 1 in Azure AD and GSuite Federation Scenario Notes](/2022/11/12/azure-ad-and-gsuite-federation-scenarios/)
- Once the B2B External Identity SAML federation has been configured, you MUST invite the GSuite Users to your tenant via a B2B Guest Invitation by folllowing [Add guest users to the directory](https://learn.microsoft.com/en-us/azure/active-directory/external-identities/add-users-administrator#add-guest-users-to-the-directory) Once invited, the guest users MUST visit one of the supported tenanted URLs such as https://portal.azure.com/resourcetenant.onmicrosoft.com as described in [supported Sign-in endpoints for SAML/WS-Fed docs](https://learn.microsoft.com/en-us/azure/active-directory/external-identities/direct-federation#sign-in-endpoints) . If they try to sign in via any other method (for example IDP initiated sign in) they will receive an error of the form ‘The requested federation realm object ‘https://accounts.google.com/o/saml2?idpid=xxxxxx’ does not exist.’ , meaning they tried to sign in to a common endpoint like https://portal.azure.com or https://myapps.microsoft.com.
- Note that if you only want to invite **Gmail.com** users you can use Google Federation steps instead [https://docs.microsoft.com/en-us/azure/active-directory/b2b/google-federation](https://docs.microsoft.com/en-us/azure/active-directory/b2b/google-federation)

## Steps to configure AAD B2B Direct Federation with GSuite Domain

1. Login to [https://admin.google.com](https://admin.google.com) -> Security -> Authentication -> SSO with SAML Applications -> Download Metadata file

![](/wp-content/uploads/2020/07/image-1.png){: width="1021" height="154" }

1. Choose Download Metadata, and save the returned GoogleIDPMetadata.xml locally

![](/wp-content/uploads/2020/07/image-2.png){: width="610" height="769" }

3. Browse to [https://portal.azure.com](https://portal.azure.com) -> Azure AD -> External Identities -> All identity providers -> New SAML/WS-Fed IdP . Choose protocol = SAML, domain name = gSuite domain name, method = parse metadata file. Browse to your GoogleIDPMetadata.xml file and hit parse, then save:
{: start="3" }

![](/wp-content/uploads/2020/07/image-5-1024x296.png){: width="1024" height="296" }

4. From [https://support.google.com/a/answer/6363817?hl=en](https://support.google.com/a/answer/6363817?hl=en) follow Step 3. “Set up Google as a SAML identity provider (IdP)” and Browse to [https://admin.google.com](https://admin.google.com) -> Apps -> SAML Apps -> New App
{: start="4" }

1. Filter existing apps by “Microsoft Office 365” and add the app
2. Download Metadata locally to .XML file
3. Save
4. Browse back to apps and choose “Microsoft Office 365”
5. Edit Attribute Mapping to be as follows

![](/wp-content/uploads/2020/07/image-4.png){: width="897" height="445" }

| IDPEmail\* | Basic Information | Primary Email |
|---|---|---|
| urn:oasis:names:tc:SAML:2.0:nameid-format:persistent | Basic Information | Primary Email |
| [http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress](http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress) | Basic Information | Primary Email |

1. From [https://support.google.com/a/answer/6363817?hl=en](https://support.google.com/a/answer/6363817?hl=en) follow Step 5. “Enable the Office 365 app” and Choose Edit Service -> Service Status -> ON for everyone

![](/wp-content/uploads/2022/07/B2BGsuiteSAMLApp1.png){: width="1024" height="434" }

_Google Admin Portal -> Apps -> Web and Mobile Apps -> Microsoft Office 365 -> User Access -> Edit_

![](/wp-content/uploads/2022/07/B2BGsuiteSAMLApp2.png){: width="1024" height="243" }

_User Access -> ON for everyone_

6. Lastly Invite the Guest GSuite domain User from Azure AD

   1. Now From Azure AD portal -> Invite New User -> Invite a user from G Suite domain
   2. G Suite user gets invite email, and clicks redemption link and signs in with G Suite credentials to redeem invite successfully
{: start="6" }

Finally, if needed you can manually configure GSuite Direct Federation using Azure AD Preview PowerShell module and example script below (note your GSuite metadata will be different)

```powershell
Connect-AzureAD

$federationSettings = New-Object Microsoft.Open.AzureAD.Model.DomainFederationSettings
$federationSettings.PassiveLogOnUri ="https://accounts.google.com/o/saml2/idp?idpid=C01ypkxdy"
$federationSettings.ActiveLogOnUri = "https://accounts.google.com/o/saml2/idp?idpid=C01ypkxdy"
$federationSettings.LogOffUri = "https://accounts.google.com/o/saml2/idp?idpid=C01ypkxdy"
$federationSettings.IssuerUri = "https://accounts.google.com/o/saml2?idpid=C01ypkxdy"
$federationSettings.SigningCertificate= "MIIDdDCC_EXAMPLECERT_lMlRYzq4"

$federationSettings.PreferredAuthenticationProtocol="Samlp"
$domainName = "jfritts.xyz"

New-AzureADExternalDomainFederation -ExternalDomainName $domainName  -FederationSettings $federationSettings
```
