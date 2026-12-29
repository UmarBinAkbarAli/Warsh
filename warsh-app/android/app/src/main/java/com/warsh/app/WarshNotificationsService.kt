package com.warsh.app

import android.content.Context
import android.util.Log
import androidx.core.app.NotificationCompat
import expo.modules.notifications.notifications.model.Notification
import expo.modules.notifications.notifications.model.NotificationAction
import expo.modules.notifications.notifications.model.NotificationBehaviorRecord
import expo.modules.notifications.notifications.model.NotificationResponse
import expo.modules.notifications.notifications.presentation.builders.ExpoNotificationBuilder
import expo.modules.notifications.service.NotificationsService
import expo.modules.notifications.service.delegates.ExpoHandlingDelegate
import expo.modules.notifications.service.delegates.ExpoPresentationDelegate
import expo.modules.notifications.service.delegates.SharedPreferencesNotificationCategoriesStore
import expo.modules.notifications.service.interfaces.HandlingDelegate

/**
 * expo-notifications with pictures. The app marks a notification with
 * [PICTURE_CATEGORY] and puts what to draw in its data; everything else, such
 * as scheduling and taps, stays with the library.
 */
class WarshNotificationsService : NotificationsService() {
  override fun getPresentationDelegate(context: Context) = object : ExpoPresentationDelegate(context) {
    override suspend fun createNotification(
      notification: Notification,
      notificationBehavior: NotificationBehaviorRecord?
    ): android.app.Notification =
      PictureNotificationBuilder(context, notification).apply { setAllowedBehavior(notificationBehavior) }.build()
  }

  override fun getHandlingDelegate(context: Context): HandlingDelegate {
    val library = ExpoHandlingDelegate(context)
    return object : HandlingDelegate by library {
      override fun handleNotificationResponse(notificationResponse: NotificationResponse) {
        // Android clears a tapped notification, but not one whose button was tapped.
        val identifier = notificationResponse.notification.notificationRequest.identifier
        getPresentationDelegate(context).dismissNotifications(listOf(identifier))
        library.handleNotificationResponse(notificationResponse)
      }
    }
  }
}

private const val PICTURE_CATEGORY = "warsh-picture"

private class PictureNotificationBuilder(context: Context, notification: Notification) :
  ExpoNotificationBuilder(context, notification, SharedPreferencesNotificationCategoriesStore(context)) {

  // Called by the library while it builds, after its own text style is set.
  override fun addActionsToBuilder(builder: NotificationCompat.Builder, categoryIdentifier: String) {
    if (categoryIdentifier != PICTURE_CATEGORY) return super.addActionsToBuilder(builder, categoryIdentifier)
    val content = notification.notificationRequest.content
    val data = content.body ?: return
    try {
      data.optJSONObject("picture")?.let { NotificationPicture(context).draw(it) }?.let { picture ->
        builder.setStyle(NotificationCompat.BigPictureStyle().bigPicture(picture).setSummaryText(content.text))
      }
    } catch (error: Exception) {
      // The words matter more than the picture: show it as text.
      Log.w("WarshNotifications", "Could not draw the notification picture", error)
    }
    data.optString("action").takeIf { it.isNotEmpty() }?.let {
      builder.addAction(buildButtonAction(NotificationAction("open", it, true)))
    }
  }
}
