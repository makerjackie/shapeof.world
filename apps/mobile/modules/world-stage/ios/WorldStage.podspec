Pod::Spec.new do |s|
  s.name = 'WorldStage'
  s.version = '1.0.0'
  s.summary = 'The page the worlds are shown in, read from the app itself.'
  s.author = 'Shape of the World'
  s.homepage = 'https://shapeof.world'
  s.license = { :type => 'AGPL-3.0-only' }
  s.platform = :ios, '16.4'
  s.source = { :path => '.' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
  s.frameworks = 'WebKit', 'UIKit'
end
