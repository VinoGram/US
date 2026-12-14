import {
  Button, Flex, HStack, Icon, IconButton, Text,
  Popover, PopoverTrigger, PopoverContent, PopoverArrow,
  PopoverBody, VStack, Box,
} from '@chakra-ui/react';
import { HelpCircle, Mic, MicOff, Monitor, MonitorOff, Volume2 } from 'lucide-react';

interface ControlBarProps {
  disabled: boolean;
  isSharing: boolean;
  partnerSharing: boolean;
  micOn: boolean;
  onToggleShare: () => void;
  onToggleMic: () => void;
}

export default function ControlBar({
  disabled, isSharing, partnerSharing, micOn, onToggleShare, onToggleMic,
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

        {/* Help popover */}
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
                    Click <b>Mic off</b> to turn on your mic so your partner can hear you.
                    Your browser will ask for permission the first time — click <b>Allow</b>.
                  </Text>
                </Box>
                <Box>
                  <HStack spacing={2} mb={1}>
                    <Icon as={Volume2} boxSize={4} color="yellow.300" />
                    <Text fontWeight="semibold">Speaker / Audio</Text>
                  </HStack>
                  <Text color="whiteAlpha.700" fontSize="xs">
                    When your partner shares their screen, click the <b>Unmute</b> button
                    that appears on the video to hear their audio.
                    Make sure your system volume is turned up and not muted.
                  </Text>
                </Box>
                <Box>
                  <HStack spacing={2} mb={1}>
                    <Icon as={Monitor} boxSize={4} color="yellow.400" />
                    <Text fontWeight="semibold">Screen sharing</Text>
                  </HStack>
                  <Text color="whiteAlpha.700" fontSize="xs">
                    Click <b>Share screen</b>, pick a window or tab, then click <b>Share</b>
                    in the browser dialog. Your partner will see it live.
                  </Text>
                </Box>
              </VStack>
            </PopoverBody>
          </PopoverContent>
        </Popover>
      </HStack>

      <HStack spacing={2} flexShrink={0}>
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
