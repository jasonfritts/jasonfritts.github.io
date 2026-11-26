---
title: "User does not have access Microsoft.Subscription/aliases/read over scope"
date: 2022-05-02 10:14:17 -0500
last_modified_at: 2022-05-02 10:17:23 -0500
categories: []
tags: []
slug: user-does-not-have-access-microsoft-subscription-aliases-read-over-scope
---

The error “User does not have access Microsoft.Subscription/aliases/read over scope providers/Microsoft.Subscription/aliases/X ” can be fixed using these steps:

1. First determine who the user or principal trying to read Microsoft.Subscription/aliases is.
2. Next as an Azure AD Global Administrator run Azure Resource Elevation process ( [https://docs.microsoft.com/en-us/azure/role-based-access-control/elevate-access-global-admin#azure-portal](https://docs.microsoft.com/en-us/azure/role-based-access-control/elevate-access-global-admin#azure-portal)) so you have “User Access Administrator” permissions at the “/” scope
3. Finally, using [Azure PowerShell](https://docs.microsoft.com/en-us/powershell)or [Azure CLI](https://docs.microsoft.com/en-us/cli/azure/install-azure-cli) cmds, add the user or principal referenced in the error to the Reader role at the root “/” scope as shown below.

```powershell
# Azure PowerShell Example:
New-AzRoleAssignment -ObjectId 1bc23456-2456-4a8a-8b9a-c327f407d41e -Scope / -RoleDefinitionName "Reader"
```

```shell
# Azure CLI Example:
az role assignment create --role Reader --assignee 1bc23456-2456-4a8a-8b9a-c327f407d41e --scope /
```

NOTE: In the above example “1bc23456-2456-4a8a-8b9a-c327f407d41e” is the Azure AD Object ID of the user or service principal who received the error. Find this value with Get-AzAdUser / Get-AzAdServiceprincipal or az ad user / az ad sp cmds.
