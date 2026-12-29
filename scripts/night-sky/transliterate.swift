// Foundation / ICU, invoked only while rebuilding the offline place index.
import Foundation
while let line = readLine() {
    let names = line.applyingTransform(StringTransform("Traditional-Simplified"), reverse: false)!
    let latin = names.applyingTransform(.mandarinToLatin, reverse: false)!
        .applyingTransform(.stripDiacritics, reverse: false)!
    print(names + "\t" + latin)
}
