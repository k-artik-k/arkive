package app.arkive.diary.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import app.arkive.diary.ui.ArkiveViewModel
import app.arkive.diary.ui.components.ArkiveIcon
import app.arkive.diary.ui.components.ArkiveIconKind
import app.arkive.diary.ui.components.BookStackLogo
import app.arkive.diary.ui.theme.LocalArkiveColors
import kotlinx.coroutines.launch

enum class AuthMode { LOGIN, REGISTER, FORGOT_PASSWORD }

@Composable
fun AuthFlowScreen(vm: ArkiveViewModel) {
    val c = LocalArkiveColors.current
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()

    var mode by remember { mutableStateOf(AuthMode.LOGIN) }
    var identifier by remember { mutableStateOf("") }
    var username by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirmPassword by remember { mutableStateOf("") }
    var recoveryCode by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf("") }
    var successMsg by remember { mutableStateOf("") }

    fun launchGoogleAuth() {
        val uri = Uri.parse(vm.api.googleAuthUrl("/"))
        runCatching {
            CustomTabsIntent.Builder().build().launchUrl(ctx, uri)
        }.onFailure {
            runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, uri)) }
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(c.bg)
            .statusBarsPadding()
            .navigationBarsPadding()
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        contentAlignment = Alignment.Center,
    ) {
        Surface(
            shape = RoundedCornerShape(18.dp),
            color = c.bgSurface,
            border = BorderStroke(1.dp, c.border),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier.padding(24.dp),
            ) {
                BookStackLogo(size = 38.dp)
                Spacer(modifier = Modifier.height(10.dp))
                Text(
                    text = when (mode) {
                        AuthMode.LOGIN -> "arKive"
                        AuthMode.REGISTER -> "Create account"
                        AuthMode.FORGOT_PASSWORD -> "Reset password"
                    },
                    color = c.text,
                    fontSize = 23.sp,
                    fontWeight = FontWeight.SemiBold,
                )
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = when (mode) {
                        AuthMode.LOGIN -> "Sign in with your username or email"
                        AuthMode.REGISTER -> "Your private place for memories"
                        AuthMode.FORGOT_PASSWORD -> "Use your username/email and ARK recovery code"
                    },
                    color = c.textMuted,
                    fontSize = 13.sp,
                    textAlign = TextAlign.Center,
                )

                Spacer(modifier = Modifier.height(18.dp))

                when (mode) {
                    AuthMode.LOGIN -> {
                        OutlinedTextField(
                            value = identifier,
                            onValueChange = { identifier = it; errorMsg = "" },
                            label = { Text("Username or email") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        OutlinedTextField(
                            value = password,
                            onValueChange = { password = it; errorMsg = "" },
                            label = { Text("Password") },
                            visualTransformation = PasswordVisualTransformation(),
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                            TextButton(onClick = {
                                mode = AuthMode.FORGOT_PASSWORD
                                errorMsg = ""
                                successMsg = ""
                            }) {
                                Text("Forgot password?", color = c.textMuted, fontSize = 12.5.sp)
                            }
                        }
                    }

                    AuthMode.REGISTER -> {
                        OutlinedTextField(
                            value = username,
                            onValueChange = { username = it; errorMsg = "" },
                            label = { Text("Username") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        OutlinedTextField(
                            value = email,
                            onValueChange = { email = it; errorMsg = "" },
                            label = { Text("Email") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        OutlinedTextField(
                            value = password,
                            onValueChange = { password = it; errorMsg = "" },
                            label = { Text("Password (min 6 chars)") },
                            visualTransformation = PasswordVisualTransformation(),
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }

                    AuthMode.FORGOT_PASSWORD -> {
                        OutlinedTextField(
                            value = identifier,
                            onValueChange = { identifier = it; errorMsg = "" },
                            label = { Text("Username or email") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        OutlinedTextField(
                            value = recoveryCode,
                            onValueChange = { recoveryCode = it; errorMsg = "" },
                            label = { Text("Recovery code (ARK-XXXX-...)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        OutlinedTextField(
                            value = password,
                            onValueChange = { password = it; errorMsg = "" },
                            label = { Text("New password (min 6 chars)") },
                            visualTransformation = PasswordVisualTransformation(),
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        OutlinedTextField(
                            value = confirmPassword,
                            onValueChange = { confirmPassword = it; errorMsg = "" },
                            label = { Text("Confirm new password") },
                            visualTransformation = PasswordVisualTransformation(),
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }

                if (errorMsg.isNotBlank()) {
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(errorMsg, color = c.danger, fontSize = 12.5.sp, textAlign = TextAlign.Center)
                }
                if (successMsg.isNotBlank()) {
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(successMsg, color = c.success, fontSize = 12.5.sp, textAlign = TextAlign.Center)
                }

                Spacer(modifier = Modifier.height(14.dp))
                Button(
                    enabled = !busy,
                    onClick = {
                        scope.launch {
                            errorMsg = ""
                            successMsg = ""
                            when (mode) {
                                AuthMode.LOGIN -> {
                                    if (identifier.isBlank() || password.isBlank()) {
                                        errorMsg = "Enter username/email and password."
                                        return@launch
                                    }
                                    busy = true
                                    val err = vm.signIn(identifier, password)
                                    busy = false
                                    if (err != null) errorMsg = err
                                }
                                AuthMode.REGISTER -> {
                                    if (username.isBlank() || email.isBlank() || password.length < 6) {
                                        errorMsg = "Enter username, valid email, and 6+ char password."
                                        return@launch
                                    }
                                    busy = true
                                    val err = vm.register(email, password, username)
                                    busy = false
                                    if (err != null) errorMsg = err
                                }
                                AuthMode.FORGOT_PASSWORD -> {
                                    if (identifier.isBlank() || recoveryCode.isBlank() || password.length < 6) {
                                        errorMsg = "Fill in identifier, recovery code, and 6+ char new password."
                                        return@launch
                                    }
                                    if (password != confirmPassword) {
                                        errorMsg = "Passwords do not match."
                                        return@launch
                                    }
                                    busy = true
                                    val err = vm.forgotPasswordReset(identifier, recoveryCode, password)
                                    busy = false
                                    if (err != null) {
                                        errorMsg = err
                                    } else {
                                        successMsg = "Password updated. Sign in below."
                                        password = ""
                                        confirmPassword = ""
                                        mode = AuthMode.LOGIN
                                    }
                                }
                            }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth().height(46.dp),
                ) {
                    Text(
                        when {
                            busy -> "Working..."
                            mode == AuthMode.LOGIN -> "Sign In"
                            mode == AuthMode.REGISTER -> "Create Account"
                            else -> "Reset Password"
                        },
                        fontWeight = FontWeight.SemiBold,
                    )
                }

                if (mode != AuthMode.FORGOT_PASSWORD) {
                    Spacer(modifier = Modifier.height(10.dp))
                    OutlinedButton(
                        enabled = !busy,
                        onClick = { launchGoogleAuth() },
                        shape = RoundedCornerShape(10.dp),
                        border = BorderStroke(1.dp, c.border),
                        modifier = Modifier.fillMaxWidth().height(46.dp),
                    ) {
                        Text("Continue with Google", color = c.text)
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = when (mode) {
                            AuthMode.LOGIN -> "No account yet?"
                            AuthMode.REGISTER -> "Already have an account?"
                            AuthMode.FORGOT_PASSWORD -> "Remembered it?"
                        },
                        color = c.textMuted,
                        fontSize = 13.sp,
                    )
                    TextButton(onClick = {
                        errorMsg = ""
                        successMsg = ""
                        mode = if (mode == AuthMode.LOGIN) AuthMode.REGISTER else AuthMode.LOGIN
                    }) {
                        Text(
                            if (mode == AuthMode.LOGIN) "Sign up" else "Sign in",
                            color = c.accent,
                            fontSize = 13.sp,
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun AppLockScreen(
    username: String,
    hasPin: Boolean,
    biometricEnabled: Boolean,
    vm: ArkiveViewModel,
) {
    val c = LocalArkiveColors.current
    val activity = LocalContext.current as? FragmentActivity
    val scope = rememberCoroutineScope()

    var pinInput by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf("") }

    fun triggerBiometric() {
        val act = activity ?: return
        val canAuth = BiometricManager.from(act).canAuthenticate(
            BiometricManager.Authenticators.BIOMETRIC_STRONG or
                BiometricManager.Authenticators.BIOMETRIC_WEAK or
                BiometricManager.Authenticators.DEVICE_CREDENTIAL
        )
        if (canAuth != BiometricManager.BIOMETRIC_SUCCESS) {
            errorMsg = "Biometric authentication unavailable on this device."
            return
        }
        val executor = ContextCompat.getMainExecutor(act)
        val prompt = BiometricPrompt(
            act,
            executor,
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    vm.unlockAppLocally()
                }

                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    if (errorCode != BiometricPrompt.ERROR_USER_CANCELED &&
                        errorCode != BiometricPrompt.ERROR_NEGATIVE_BUTTON
                    ) {
                        errorMsg = errString.toString()
                    }
                }
            }
        )
        val info = BiometricPrompt.PromptInfo.Builder()
            .setTitle("Unlock arKive")
            .setSubtitle("Verify identity for @$username")
            .setAllowedAuthenticators(
                BiometricManager.Authenticators.BIOMETRIC_STRONG or
                    BiometricManager.Authenticators.BIOMETRIC_WEAK or
                    BiometricManager.Authenticators.DEVICE_CREDENTIAL
            )
            .build()
        prompt.authenticate(info)
    }

    LaunchedEffect(biometricEnabled) {
        if (biometricEnabled) triggerBiometric()
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(c.bg)
            .statusBarsPadding()
            .navigationBarsPadding()
            .imePadding()
            .padding(24.dp),
        contentAlignment = Alignment.Center,
    ) {
        Surface(
            shape = RoundedCornerShape(18.dp),
            color = c.bgSurface,
            border = BorderStroke(1.dp, c.border),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier.padding(24.dp),
            ) {
                BookStackLogo(size = 36.dp)
                Spacer(modifier = Modifier.height(12.dp))
                Text("arKive Vault Locked", color = c.text, fontSize = 20.sp, fontWeight = FontWeight.SemiBold)
                Spacer(modifier = Modifier.height(4.dp))
                Text("@$username", color = c.textMuted, fontSize = 13.sp)
                Spacer(modifier = Modifier.height(18.dp))

                if (biometricEnabled) {
                    OutlinedButton(
                        onClick = { triggerBiometric() },
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, c.accent),
                        modifier = Modifier.fillMaxWidth().height(48.dp),
                    ) {
                        ArkiveIcon(ArkiveIconKind.FINGERPRINT, size = 18.dp, tint = c.accent)
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Unlock with Fingerprint", color = c.accent, fontWeight = FontWeight.Medium)
                    }
                    if (hasPin) Spacer(modifier = Modifier.height(14.dp))
                }

                if (hasPin) {
                    OutlinedTextField(
                        value = pinInput,
                        onValueChange = { pinInput = it; errorMsg = "" },
                        label = { Text("Enter App Lock PIN") },
                        visualTransformation = PasswordVisualTransformation(),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Spacer(modifier = Modifier.height(12.dp))
                    Button(
                        enabled = !busy && pinInput.isNotBlank(),
                        onClick = {
                            scope.launch {
                                busy = true
                                errorMsg = ""
                                try {
                                    val ok = vm.api.verifyAppPin(pinInput.trim())
                                    if (ok) vm.unlockAppLocally()
                                    else errorMsg = "Incorrect PIN"
                                } catch (e: Exception) {
                                    errorMsg = e.message ?: "Incorrect PIN"
                                } finally {
                                    busy = false
                                }
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = c.accent, contentColor = c.accentContrast),
                        modifier = Modifier.fillMaxWidth().height(46.dp),
                    ) { Text(if (busy) "Verifying..." else "Unlock with PIN") }
                }

                if (errorMsg.isNotBlank()) {
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(errorMsg, color = c.danger, fontSize = 12.5.sp, textAlign = TextAlign.Center)
                }

                Spacer(modifier = Modifier.height(10.dp))
                TextButton(onClick = { vm.signOut() }) {
                    Text("Sign out instead", color = c.textMuted, fontSize = 12.5.sp)
                }
            }
        }
    }
}
