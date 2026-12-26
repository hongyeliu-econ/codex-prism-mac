// Codex Prism R6 · Modified 2026-12-26 · GPL-3.0-only · See NOTICE
// Local macOS publisher · GPL-3.0-only · 2026-12-17
import Foundation
import Security
import CryptoKit

func fail(_ reason: String) -> Never {
    FileHandle.standardError.write(Data((reason + "\n").utf8))
    exit(1)
}

guard CommandLine.arguments.count == 3 else { fail("Expected action and project") }
let action = CommandLine.arguments[1]
let project = CommandLine.arguments[2].lowercased()
guard ["init","sign"].contains(action),
      project.range(of: #"^[a-z0-9][a-z0-9-]{0,38}/[a-z0-9][a-z0-9_.-]{0,99}$"#, options: .regularExpression) != nil
      else { fail("Invalid action or project") }
let tag = Data("local.codexprism.r6.ui.v1/\(project)-r6".utf8)
let query: [CFString: Any] = [
    kSecClass: kSecClassKey, kSecAttrKeyType: kSecAttrKeyTypeECSECPrimeRandom,
    kSecAttrKeyClass: kSecAttrKeyClassPrivate, kSecAttrApplicationTag: tag,
    kSecReturnRef: true
]
var item: CFTypeRef?
let status = SecItemCopyMatching(query as CFDictionary, &item)
var error: Unmanaged<CFError>?
let key: SecKey
if status == errSecItemNotFound && action == "init" {
    let attributes: [CFString: Any] = [
        kSecAttrKeyType: kSecAttrKeyTypeECSECPrimeRandom, kSecAttrKeySizeInBits: 256,
        kSecPrivateKeyAttrs: [
            kSecAttrIsPermanent: true, kSecAttrApplicationTag: tag,
            kSecAttrLabel: "Codex Prism R6 UI · \(project)", kSecAttrIsExtractable: false
        ] as [CFString: Any]
    ]
    guard let newKey = SecKeyCreateRandomKey(attributes as CFDictionary, &error) else {
        fail("Key generation failed: \(String(describing: error?.takeRetainedValue()))")
    }
    key = newKey
} else if status == errSecSuccess {
    key = item as! SecKey
} else {
    fail("Publisher key unavailable (\(status))")
}
switch action {
case "init":
    guard let pub = SecKeyCopyPublicKey(key),
          let bytes = SecKeyCopyExternalRepresentation(pub, &error) else { fail("No public key") }
    print((bytes as Data).base64EncodedString())
case "sign":
    let data = FileHandle.standardInput.readDataToEndOfFile()
    guard !data.isEmpty, let der = SecKeyCreateSignature(key, .ecdsaSignatureMessageX962SHA256, data as CFData, &error),
          let signature = try? P256.Signing.ECDSASignature(derRepresentation: der as Data)
        else { fail("Signature failed") }
    print(signature.rawRepresentation.base64EncodedString())
default: fail("Expected init or sign")
}
