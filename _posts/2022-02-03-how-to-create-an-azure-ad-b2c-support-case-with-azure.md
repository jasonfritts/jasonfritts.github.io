---
title: "How to create an Azure AD B2C support case with Azure Support diagnostic consent."
date: 2022-02-03 17:09:57 -0500
last_modified_at: 2022-02-03 17:12:43 -0500
categories: []
tags: []
slug: how-to-create-an-azure-ad-b2c-support-case-with-azure-support-diagnostic-consent
---

To grant an Azure AD B2C support engineer proper consent to your Azure AD B2C tenant diagnostic logs, please follow the below steps.

**Note:** <br>These steps must be followed by a user who has a valid Guest\External account access to your Azure AD B2C tenant. Meaning, you can use the Azure Portal’s directory switcher to switch between your standard Azure AD tenant and login to your Azure AD B2C tenant. This user should also have administrative permissions in the Azure AD B2C tenant.

**Steps**

1. First from your standard Azure AD tenant, open a new support case via Azure Portal’s support blade at [https://aka.ms/azuresupportrequest](https://aka.ms/azuresupportrequest)

2. Chose the following options

   - Issue Type = Technical
   - Subscription = &lt;Select the Azure Billing Subscription for your Azure AD B2C tenant>
   - Service = All Services
   - Service Type = Azure Active Directory Business To Consumer (B2C)

Example:

![Example](/wp-content/uploads/2022/02/image.png){: width="768" height="798" }

3. On the next blade, be sure to fill out the following options:

   - Which B2C tenant is the problem occurring in? = Fill out the b2ctenant.onmicrosoft.com or tenant ID of your B2C TENANT
   - Advanced diagnostic information = Yes , so Azure support engineer has permissions for the life of the support case to access your B2C tenant diagnostic logs.
{: start="3" }

Example:

![](/wp-content/uploads/2022/02/image-1.png){: width="715" height="1024" }

4. At this point you can submit the case, and then share your case # with your Azure AD B2C support engineer so they can use it to review B2C diagnostic logs.
{: start="4" }
