import {
  Button, Flex, HStack, Icon, IconButton, Text,
  Popover, PopoverTrigger, PopoverContent, PopoverArrow,
  PopoverBody, VStack, Box,
} from '@chakra-ui/react';
import { HelpCircle, Mic, MicOff, Monitor, MonitorOff, Volume2, Video, VideoOff, EyeOff, Eye } from 'lucide-react';

interface ControlBarProps {
  disabled: boolean;
  isSharing: boolean;
  partnerSharing: boolean;
  micOn: boolean;
  cameraOn: boolean;
  cameraVisible: boolean;
  isHost: boolean;
  onToggleShare: () => void;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onToggleCameraVisible: () => void;
}

export default function ControlBar({
  disabled, isSharing, partnerSharing, micOn,
  cameraOn, cameraVisible, isHost,
  onToggleShare, onToggleMic, onToggleCamera, onToggleCameraVisible,
}: ControlBarProps) {
  const shareDisabled = disabled || (!isSharing && partnerSharing);

  return (
    <Flex
      direction={{ base: 'column', sm: 'row' }}
      align={{ base: 'stretch', sm: 'center' }}
      justify={{ sm: 'space-between' }}
      gap={3}
      borderRadius="2xl"
      border="1px solid"
      borderColor="whiteAlpha.200"
      bg="blackAlpha.600"
      p={3}
      px={{ sm: 4 }}
      backdropFilter="blur(12px)"
    >
      <HStack spacing={2} px={2}>
        <Text fontSize="sm" color="whiteAlpha.600">
          {!isSharing && partnerSharing
            ? 'Your partner is sharing — wait for them to stop before sharing yours.'
            : 'Use headphones to keep your voices from echoing.'}
        </Text>

        <Popover placement="top" trigger="hover">
          <PopoverTrigger>
            <IconButton
              aria-label="Help"
              icon={<Icon as={HelpCircle} boxSize={4} />}
              size="xs"
              variant="ghost"
              color="whiteAlpha.500"
              _hover={{ color: 'whiteAlpha.900' }}
              flexShrink={0}
            />
          </PopoverTrigger>
          <PopoverContent
            bg="gray.800"
            border="1px solid"
            borderColor="whiteAlpha.200"
            color="whiteAlpha.900"
            maxW="xs"
            fontSize="sm"
          >
            <PopoverArrow bg="gray.800" />
            <PopoverBody>
              <VStack align="start" spacing={3}>
                <Box>
                  <HStack spacing={2} mb={1}>
                    <Icon as={Mic} boxSize={4} color="green.300" />
                    <Text fontWeight="semibold">Microphone</Text>
                  </HStack>
                  <Text color="whiteAlpha.700" fontSize="xs">
                    Click <b>Mic off</b> to turn on your mic so others can hear you.
                  </Text>
                </Box>
                <Box>
                  <HStack spacing={2} mb={1}>
                    <Icon as={Video} boxSize={4} color="blue.300" />
                    <Text fontWeight="semibold">Camera</Text>
                  </HStack>
                  <Text color="whiteAlpha.700" fontSize="xs">
                    Turn on your camera to show your face. As host you can also hide your feed from viewers.
                  </Text>
                </Box>
                <Box>
                  <HStack spacing={2} mb={1}>
                    <Icon as={Volume2} boxSize={4} color="yellow.300" />
                    <Text fontWeight="semibold">Speaker / Audio</Text>
                  </HStack>
                  <Text color="whiteAlpha.700" fontSize="xs">
                    When someone shares their screen, click <b>Unmute</b> on the video to hear audio.
                  </Text>
                </Box>
                <Box>
                  <HStack spacing={2} mb={1}>
                    <Icon as={Monitor} boxSize={4} color="yellow.400" />
                    <Text fontWeight="semibold">Screen sharing</Text>
                  </HStack>
                  <Text color="whiteAlpha.700" fontSize="xs">
                    Click <b>Share screen</b>, pick a window or tab, then click <b>Share</b>.
                  </Text>
                </Box>
              </VStack>
            </PopoverBody>
          </PopoverContent>
        </Popover>
      </HStack>

      <HStack spacing={2} flexShrink={0} flexWrap="wrap">
        <Button
          onClick={onToggleMic}
          isDisabled={disabled}
          leftIcon={<Icon as={micOn ? Mic : MicOff} boxSize={4} />}
          variant="outline"
          borderRadius="xl"
          size="sm"
          borderColor={micOn ? 'green.400' : 'whiteAlpha.200'}
          color={micOn ? 'green.300' : 'whiteAlpha.800'}
          bg={micOn ? 'rgba(72,187,120,0.15)' : 'transparent'}
          _hover={{ bg: micOn ? 'rgba(72,187,120,0.25)' : 'whiteAlpha.100' }}
          _active={{ transform: 'scale(0.95)' }}
        >
          {micOn ? 'Mic on' : 'Mic off'}
        </Button>

        <Button
          onClick={onToggleCamera}
          isDisabled={disabled}
          leftIcon={<Icon as={cameraOn ? Video : VideoOff} boxSize={4} />}
          variant="outline"
          borderRadius="xl"
          size="sm"
          borderColor={cameraOn ? 'blue.400' : 'whiteAlpha.200'}
          color={cameraOn ? 'blue.300' : 'whiteAlpha.800'}
          bg={cameraOn ? 'rgba(66,153,225,0.15)' : 'transparent'}
          _hover={{ bg: cameraOn ? 'rgba(66,153,225,0.25)' : 'whiteAlpha.100' }}
          _active={{ transform: 'scale(0.95)' }}
        >
          {cameraOn ? 'Cam on' : 'Cam off'}
        </Button>

        {/* Host only: hide/reveal their camera from viewers without stopping the track */}
        {isHost && cameraOn && (
          <IconButton
            aria-label={cameraVisible ? 'Hide camera from viewers' : 'Show camera to viewers'}
            icon={<Icon as={cameraVisible ? Eye : EyeOff} boxSize={4} />}
            onClick={onToggleCameraVisible}
            isDisabled={disabled}
            variant="outline"
            borderRadius="xl"
            size="sm"
            borderColor={cameraVisible ? 'whiteAlpha.300' : 'orange.400'}
            color={cameraVisible ? 'whiteAlpha.600' : 'orange.300'}
            bg={cameraVisible ? 'transparent' : 'rgba(237,137,54,0.15)'}
            _hover={{ bg: cameraVisible ? 'whiteAlpha.100' : 'rgba(237,137,54,0.25)' }}
            _active={{ transform: 'scale(0.95)' }}
            title={cameraVisible ? 'Hide your camera from viewers' : 'Reveal your camera to viewers'}
          />
        )}

        <Button
          onClick={onToggleShare}
          isDisabled={shareDisabled}
          leftIcon={<Icon as={isSharing ? MonitorOff : Monitor} boxSize={4} />}
          borderRadius="xl"
          size="sm"
          bg={isSharing ? 'rgba(239,68,68,0.15)' : 'yellow.400'}
          color={isSharing ? 'red.300' : 'gray.900'}
          border="1px solid"
          borderColor={isSharing ? 'rgba(248,113,113,0.4)' : 'transparent'}
          _hover={{ bg: isSharing ? 'rgba(239,68,68,0.25)' : 'yellow.300' }}
          _active={{ transform: 'scale(0.95)' }}
          boxShadow={isSharing ? 'none' : '0 4px 14px rgba(236,201,75,0.3)'}
        >
          {isSharing ? 'Stop sharing' : 'Share screen'}
        </Button>
      </HStack>
    </Flex>
  );
}
