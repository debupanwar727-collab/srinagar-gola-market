# Srinagar Gola Market — Starter App

A mobile-first shopping storefront/PWA demo for a local marketplace in Srinagar Garhwal.

## Included
- Responsive shopping storefront
- Search and category filter
- Product cards and cart
- Demo checkout form
- Cart saved in browser local storage
- PWA manifest and service worker for installable website experience

## Run locally
Open `index.html` in a browser, or serve this folder with any static web server.

## Publish as a website
Upload the folder to GitHub and connect the repository to GitHub Pages, Netlify, or Vercel.

## Android APK
This starter is a PWA, not a signed APK. After publishing the site on HTTPS, it can be packaged as an Android app using a Trusted Web Activity (Bubblewrap) or a Capacitor Android project. A release APK requires Android build tooling and signing.

## Important demo limitations
- Product data is sample data; replace it with actual local shop inventory and prices.
- Checkout currently stores a demo order on the same device only.
- No live payment gateway, server database, admin login, delivery-boy app, WhatsApp order routing, or real order tracking is connected yet.
- To make it production-ready, add a backend/API, database, authentication, payment provider credentials, order notifications, and admin/delivery workflows.