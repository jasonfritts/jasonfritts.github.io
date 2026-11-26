---
title: "AAD DS LDAPS Troubleshooting"
date: 2019-05-14 14:37:59 -0500
last_modified_at: 2019-05-14 14:52:46 -0500
categories: []
tags: []
---

While working with customers to enable LDAPS for their Azure AD Domain Services managed domain, we often have trouble performing a successful LDAPS Bind using the tool LDP.exe. Below are the troubleshooting steps to determine root cause.

Verify Network Connectivity

Always verify that the network connectivity to port 636 exists via DNS name and IP address before troubleshooting further.<br><br>1. Browse to [https://portal.azure.com](https://portal.azure.com) -> All Services (top left) -> Azure AD Domain Services -> &lt;managed domain name> -> Properties blade. And verify the following attributes:

- Secure LDAP = Enabled
- Secure LDAP certificate thumbprint (copy and save for later)
- Secure LDAP certificate = Not Expired
- Secure LDAP external IP address

![](/wp-content/uploads/2019/05/aaddsproperties.png){: width="768" height="305" }

_Verify LDAPS public IP and certificate thumbprint_

2. [Download\Install PortQryUI](https://www.microsoft.com/en-us/download/details.aspx?id=24009)

3. Open PortQry UI and perform a verification on the Secure LDAP external IP address on TCP port 636 to verify you see the port LISTENING.<br><br>If network connectivity doesnt exist, verify that the AAD DS Network Security Group (NSG) is allowing inbound traffic from client workstation to AAD DS subnet on TCP\636

![](/wp-content/uploads/2019/05/portqryui1.png){: width="443" height="486" }

_Test TCP 636 connectivity to public IP of AAD DS<br>_

4. Once network connectivity to the public IP of LDAPS on TCP\636 has been confirmed. Perform the same test, but use any DNS name you have registered for this public IP. Example: ldapstest.jasonfritts.me.

5. Next verify that this certificate has been imported in the following locations on your workstation’s Computer certificate store

1. Open the certificates MMC snap-in to your Local Computer certificate store per instructions [found here](https://docs.microsoft.com/en-us/dotnet/framework/wcf/feature-details/how-to-view-certificates-with-the-mmc-snap-in)
2. Browse to the Trusted Root Certification Authorities\Certificates store and verify certificate with ” <br>&lt;aad ds domain name> ” is found listed.

![](/wp-content/uploads/2019/05/cert1.png){: width="768" height="161" }

_Open Local Computer certificate MMC, Check Trusted Root Cert Store to verify AAD DS self-signed certificate is trusted by computer<br>_

![](/wp-content/uploads/2019/05/cert2-1.png){: width="300" height="385" }

_Verify that certificate thumbprint matches LDAPS thumbprint found in portal_

You can also verify this via an administrative PowerShell cmd prompt and cmds like:

```powershell
PS C:\> cd cert:\
PS Cert:\> Get-ChildItem -Path '53F65017E5614959824FA5147A8173CAF8662D73' -Recurse
```

![](/wp-content/uploads/2019/05/cert3.png){: width="644" height="258" }

If this certificate is not found in this location, please use the More actions -> Import action to import your self-signed AAD DS LDAPS certificate into the Trusted Root Certificate store of your Computer cert store and then retry your LDP.exe connection.<br><br>Until the self-signed certificate is trusted by your local computer, LDP.EXE will result in the error “Error: &lt;0x51>: Fail to connect to jasonfritts.onmicrosoft.com”.

![](/wp-content/uploads/2019/05/ldp.png){: width="543" height="234" }

_LDP.exe: Error &lt;0x51> Fail to connect to_

You can then check the Windows Event Log on the client machine and you will find a Event in System log with Source = Schannel and EventID 36882 complaining about Certificate received from the remote server was issued by an untrusted certificate authority.

![](/wp-content/uploads/2019/05/eventerror.png){: width="768" height="225" }

_Windows System Event 36882 indicating received cert not trusted_

6. Once the self-signed certificate has been added to your Computer’s Trusted Root Certificate Store, you will be able to

![](/wp-content/uploads/2019/05/connected.png){: width="1024" height="285" }

_Connected via LDP.exe successfully_

![](/wp-content/uploads/2019/05/bind1.png){: width="899" height="341" }

_Connected, next bind via credentials_

![](/wp-content/uploads/2019/05/bind2.png){: width="292" height="269" }

_Bind with credentials of AAD DC Administrator_

![](/wp-content/uploads/2019/05/tree.png){: width="622" height="212" }

_Once bound, use View -> Tree to view AD partitions_

![](/wp-content/uploads/2019/05/tree2.png){: width="1024" height="241" }

_Review the Tree to verify all objects are listed_

Hope this helps someone!
