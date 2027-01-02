import type { CatalogSort } from '@elevate/core'
import { Link } from 'expo-router'
import { GraduationCap, Search, SearchX } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, TextInput, View } from 'react-native'
import { ClassCard } from '@/components/ClassCard'
import { CourseCard } from '@/components/CourseCard'
import { LanguageSwitch } from '@/components/LanguageSwitch'
import { PoweredBy } from '@/components/PoweredBy'
import { useTabBarInset } from '@/components/TabBar'
import { TeacherIntro } from '@/components/TeacherIntro'
import { useErrorMessage } from '@/lib/api-error'
import { useCategories, useClassList, useCourseList } from '@/lib/catalog'
import { categoryName } from '@/lib/categories'
import { usePreferences } from '@/lib/preferences'
import { columnsFor, useBreakpoint } from '@/lib/responsive'
import { useTheme } from '@/theme/ThemeProvider'
import { Button, Card, Chip, EmptyState, Grid, Screen, Skeleton, Text } from '@/ui'

/**
 * The home page of a teacher's course site: who they are, the classes coming up and their courses,
 * with one search over both (ADR 027). A site with no class shows its courses alone.
 */
export default function Courses() {
  const theme = useTheme()
  const { t } = usePreferences()
  const errorMessage = useErrorMessage()
  const { isLg, inner } = useBreakpoint()
  const tabBarInset = useTabBarInset()
  const [query, setQuery] = useState('')
  const [q, setQ] = useState('')
  const [category, setCategory] = useState<string | undefined>(undefined)
  const [sort, setSort] = useState<CatalogSort>('newest')
  const categories = useCategories()
  const courses = useCourseList({ q, category, sort })
  const classes = useClassList({ q, category })
  // Whether the site has classes at all, whatever is searched for. The same query when nothing is.
  const hasClasses = (useClassList().data?.length ?? 0) > 0

  useEffect(() => {
    const id = setTimeout(() => setQ(query.trim()), 350)
    return () => clearTimeout(id)
  }, [query])

  const items = courses.data?.pages.flatMap((p) => p.items) ?? []
  const classItems = classes.data ?? []
  // A teacher with a few courses gets larger cards rather than a row that is mostly empty.
  const columns = columnsFor(
    inner,
    260,
    theme.space[5],
    courses.isSuccess ? Math.max(3, items.length, classItems.length) : undefined,
  )
  const searching = q.length > 0 || !!category
  // A teacher with nothing live yet, which is not a search that found nothing.
  const none = !searching && courses.isSuccess && items.length === 0
  // One row of classes beside the courses, or every class that a search found.
  const shownClasses = searching ? classItems : classItems.slice(0, Math.max(3, columns))
  // The classes are the answer then, and the courses say nothing.
  const classesOnly = courses.isSuccess && items.length === 0 && classItems.length > 0

  const sortChips = (
    <View style={{ flexDirection: 'row', gap: theme.space[2] }}>
      <Chip
        label={t('learnerExplore.sort.newest')}
        selected={sort === 'newest'}
        onPress={() => setSort('newest')}
      />
      <Chip
        label={t('learnerExplore.sort.popular')}
        selected={sort === 'popular'}
        onPress={() => setSort('popular')}
      />
    </View>
  )

  // Over the courses: their own heading when there are classes too, and else how many there are.
  const coursesHead = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      {hasClasses ? (
        <Text variant="h2">{t('learnerExplore.courses.title')}</Text>
      ) : (
        <Text variant="eyebrow" tone="secondary">
          {courses.isPending
            ? t('learnerExplore.count.loading')
            : courses.hasNextPage
              ? t('learnerExplore.count.more', { count: items.length })
              : t(items.length === 1 ? 'learnerExplore.count.one' : 'learnerExplore.count.other', {
                  count: items.length,
                })}
        </Text>
      )}
      {isLg && !hasClasses ? null : sortChips}
    </View>
  )

  return (
    <Screen bottomInset={tabBarInset}>
      <View style={{ gap: theme.space[6] }}>
        {!searching ? <TeacherIntro /> : null}

        <View style={{ gap: theme.space[3] }}>
          {/* One line on a wide page: the search takes what the sort order and language leave. */}
          <View
            style={{
              flexDirection: isLg ? 'row' : 'column',
              alignItems: isLg ? 'center' : 'stretch',
              gap: isLg ? theme.space[5] : theme.space[3],
            }}
          >
            {isLg ? null : <LanguageSwitch />}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: theme.space[3],
                height: theme.sizes.controlLg,
                ...(isLg ? { flex: 1 } : {}),
                paddingHorizontal: theme.space[4],
                borderRadius: theme.radii.control,
                borderWidth: 1,
                borderColor: theme.colors.borderStrong,
                backgroundColor: theme.colors.surface,
              }}
            >
              <Search size={20} color={theme.colors.inkTertiary} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={t(
                  hasClasses ? 'learnerExplore.search.both' : 'learnerExplore.search.placeholder',
                )}
                placeholderTextColor={theme.colors.inkTertiary}
                style={[theme.text.body, { flex: 1, color: theme.colors.ink, paddingVertical: 0 }]}
                returnKeyType="search"
                maxLength={100}
                accessibilityLabel={t(
                  hasClasses ? 'learnerExplore.search.both' : 'learnerExplore.search.label',
                )}
              />
            </View>
            {isLg && !hasClasses ? sortChips : null}
            {isLg ? <LanguageSwitch /> : null}
          </View>
          {/* Chips only help when the teacher's courses are of more than one kind. */}
          {(categories.data?.length ?? 0) > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: theme.space[2], paddingVertical: 2 }}
            >
              <Chip
                label={t('learnerExplore.category.all')}
                selected={!category}
                onPress={() => setCategory(undefined)}
              />
              {(categories.data ?? []).map((c) => (
                <Chip
                  key={c.slug}
                  label={
                    c.count
                      ? t('learnerExplore.category.withCount', {
                          category: categoryName(c.slug, t),
                          count: c.count,
                        })
                      : categoryName(c.slug, t)
                  }
                  selected={category === c.slug}
                  onPress={() => setCategory(category === c.slug ? undefined : c.slug)}
                />
              ))}
            </ScrollView>
          ) : null}
          {hasClasses ? null : coursesHead}
        </View>

        {shownClasses.length > 0 ? (
          <View style={{ gap: theme.space[4] }} testID="home-classes">
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'baseline',
                justifyContent: 'space-between',
                gap: theme.space[3],
              }}
            >
              <Text variant="h2">
                {t(searching ? 'learnerClasses.home.found' : 'learnerClasses.home.title')}
              </Text>
              {!searching && classItems.length > shownClasses.length ? (
                <Link href="/classes" asChild>
                  <Pressable accessibilityRole="link" hitSlop={8}>
                    <Text variant="smallStrong" style={{ color: theme.colors.brandFg }}>
                      {t('learnerClasses.home.seeAll')}
                    </Text>
                  </Pressable>
                </Link>
              ) : null}
            </View>
            <Grid columns={columns} gap={theme.space[5]}>
              {shownClasses.map((item) => (
                <ClassCard key={item.id} item={item} />
              ))}
            </Grid>
          </View>
        ) : null}

        {hasClasses && items.length > 0 ? coursesHead : null}

        {courses.isPending ? (
          <Grid columns={columns} gap={theme.space[5]}>
            {['a', 'b', 'c', 'd', 'e', 'f'].slice(0, Math.max(3, columns)).map((k) => (
              <Card key={k} padded={false}>
                <Skeleton height={180} radius={0} />
                <View style={{ padding: theme.space[4], gap: theme.space[2] }}>
                  <Skeleton width="40%" height={12} />
                  <Skeleton width="85%" height={20} />
                  <Skeleton width="60%" height={14} />
                </View>
              </Card>
            ))}
          </Grid>
        ) : courses.isError ? (
          <EmptyState
            tone="danger"
            title={t('learnerExplore.error.title')}
            body={errorMessage(courses.error)}
            action={{ label: t('learnerCommon.error.retry'), onPress: () => courses.refetch() }}
          />
        ) : classesOnly ? null : none ? (
          <EmptyState
            icon={GraduationCap}
            title={t('learnerExplore.none.title')}
            body={t('learnerExplore.none.body')}
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title={t('learnerExplore.empty.title')}
            body={t('learnerExplore.empty.body')}
            action={{
              label: t('learnerExplore.empty.clear'),
              onPress: () => {
                setQuery('')
                setCategory(undefined)
              },
            }}
          />
        ) : (
          <View style={{ gap: theme.space[5] }}>
            <Grid columns={columns} gap={theme.space[5]}>
              {items.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </Grid>
            {courses.hasNextPage ? (
              <View style={{ alignItems: 'center' }}>
                <Button
                  label={t('learnerExplore.loadMore')}
                  variant="secondary"
                  loading={courses.isFetchingNextPage}
                  onPress={() => courses.fetchNextPage()}
                />
              </View>
            ) : null}
          </View>
        )}

        <PoweredBy />
      </View>
    </Screen>
  )
}
