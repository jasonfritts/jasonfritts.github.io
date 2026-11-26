---
title: "Granting Azure AD Service Principal a Azure AD Directory Role"
date: 2019-01-05 17:49:11 -0500
last_modified_at: 2021-01-05 09:40:06 -0500
categories: []
tags: []
slug: granting-azure-ad-service-principal-a-azure-ad-directory-role
---

Occasionally customers utilize Azure AD service principals for automation of Azure AD management tasks. In this scenario, you must grant the service principal the necessary Azure AD directory role permissions to complete the task. This can be performed using [AzureADPreview PowerShell module](https://docs.microsoft.com/en-us/powershell/azure/active-directory/install-adv2?view=azureadps-2.0)

```powershell
# Connect with Azure AD Global Admin or user with permissions
Connect-AzureAD

# Find Azure AD role by built in name
$role = Get-AzureADMSRoleDefinition -Filter "DisplayName eq 'Security Administrator'"

# Find Azure AD service principal by display name
$sp = Get-AzureADServicePrincipal -Filter "DisplayName eq 'test123'"

# Assign Azure AD role to service principal
New-AzureADMSRoleAssignment -RoleDefinitionId $role.Id -PrincipalId $sp.ObjectId -ResourceScope "/"
```

NOTE: You can also now perform this directly from Azure AD Portal ->[Roles and Administrators blade](https://portal.azure.com/#blade/Microsoft_AAD_IAM/ActiveDirectoryMenuBlade/RolesAndAdministrators) -> Role -> Add Assignments -> Select members -> Filter by service principal display name
