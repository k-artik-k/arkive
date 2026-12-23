# Keep pure native Kotlin/kotlinx.serialization & app classes for R8 shrinking
-keep class app.arkive.diary.** { *; }
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.**
-keepclassmembers class app.arkive.diary.data.model.** {
    *;
}
